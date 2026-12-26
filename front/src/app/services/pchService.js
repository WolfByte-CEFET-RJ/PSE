// ============================================================================
// pchService.js
// Serviço do PCH (Plano de Capacidade Horária) — Etapa 05.
//
// O QUE É O PCH?
//   É a grade semanal de horários livres de cada pessoa (Trainee ou Membro).
//   Ela é renovada a cada semestre, porque a grade da faculdade muda.
//
// COMO OS DADOS SÃO GUARDADOS? (Pensando em economia no Firebase)
//   - Coleção: /pch_disponibilidades
//   - ID do documento: `${userId}_${semestre}` (ex: "uid123_2026.2")
//     -> ID previsível = 1 única leitura direta (getDoc), sem queries caras.
//   - Guardamos SOMENTE os horários LIVRES no array `slots`
//     (ex: ["seg_08", "qua_14"]). Horário ausente = ocupado.
//     -> Documento minúsculo (~0,6 KB por pessoa).
// ============================================================================

import { collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { getPreviousSemesterString } from './systemService';

const PCH_COLLECTION = 'pch_disponibilidades';

// Dias exibidos na grade (Segunda a Sábado)
export const PCH_DAYS = [
  { id: 'seg', label: 'Seg' },
  { id: 'ter', label: 'Ter' },
  { id: 'qua', label: 'Qua' },
  { id: 'qui', label: 'Qui' },
  { id: 'sex', label: 'Sex' },
  { id: 'sab', label: 'Sáb' },
];

// Faixas de 1 hora: 08 (08:00–09:00) até 21 (21:00–22:00) = 14 faixas
export const PCH_HOURS = Array.from({ length: 14 }, (_, i) => String(8 + i).padStart(2, '0'));

// Atalhos de turno usados nos botões rápidos da grade
export const PCH_SHIFTS = {
  manha: ['08', '09', '10', '11'],
  tarde: ['13', '14', '15', '16', '17'],
  noite: ['18', '19', '20', '21'],
};

// Conjunto com todos os IDs válidos (usado para validar e limpar dados)
const VALID_SLOT_IDS = new Set(
  PCH_DAYS.flatMap((d) => PCH_HOURS.map((h) => `${d.id}_${h}`))
);

/** Monta o identificador de um bloco: buildSlotId('seg', '08') -> "seg_08" */
export function buildSlotId(dayId, hour) {
  return `${dayId}_${hour}`;
}

/**
 * Limpa a lista de slots: remove duplicados e qualquer valor inválido,
 * e devolve em ordem estável (dia -> hora). Protege o banco contra lixo.
 */
export function sanitizeSlots(slots = []) {
  if (!Array.isArray(slots)) return [];
  const unique = new Set(slots.filter((s) => VALID_SLOT_IDS.has(s)));
  return PCH_DAYS.flatMap((d) =>
    PCH_HOURS.map((h) => `${d.id}_${h}`).filter((id) => unique.has(id))
  );
}

/** Monta o ID determinístico do documento: "uid123_2026.2" */
export function buildPchDocId(userId, semestre) {
  return `${userId}_${semestre}`;
}

/**
 * Busca o PCH de um usuário em um semestre/edição.
 * Custo: 1 leitura. Retorna null se a pessoa ainda não preencheu.
 */
export async function getUserPch(userId, semestre) {
  if (!userId || !semestre) return null;
  const snap = await getDoc(doc(db, PCH_COLLECTION, buildPchDocId(userId, semestre)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Busca o PCH do semestre ANTERIOR (para o botão "📋 Copiar do Semestre Anterior").
 * Ex: semestre ativo "2026.2" -> busca "2026.1".
 */
export async function getPreviousSemesterPch(userId, activeSemester) {
  const prevSemester = getPreviousSemesterString(activeSemester);
  const data = await getUserPch(userId, prevSemester);
  return { prevSemester, data };
}

/**
 * Salva o PCH de forma ATÔMICA (writeBatch = tudo ou nada):
 *   1. /pch_disponibilidades/{uid}_{semestre} -> grade completa
 *   2. /users/{uid} -> ultimoPchSemestre + pchTotalHoras (o AuthContext lê isso
 *      no login, sem gastar leitura extra para saber se o PCH está em dia)
 *   3. /applications/{appId} (só Trainee) -> pchSlots + pchTotalHoras
 *      (usado na Etapa 06 pelo Mapa de Calor e Smart Matching)
 */
export async function saveUserPch({
  userId,
  semestre,
  tipoUsuario,
  equipes = [],
  slots = [],
  applicationId = null,
}) {
  if (!userId || !semestre) {
    throw new Error('Usuário ou semestre não informado para salvar o PCH.');
  }

  const cleanSlots = sanitizeSlots(slots);
  const totalHorasLivres = cleanSlots.length;
  const batch = writeBatch(db);

  batch.set(doc(db, PCH_COLLECTION, buildPchDocId(userId, semestre)), {
    userId,
    semestre,
    tipoUsuario: tipoUsuario === 'trainee' ? 'trainee' : 'membro',
    equipes: Array.isArray(equipes) ? equipes : [],
    slots: cleanSlots,
    totalHorasLivres,
    atualizadoEm: serverTimestamp(),
  });

  batch.update(doc(db, 'users', userId), {
    ultimoPchSemestre: semestre,
    pchTotalHoras: totalHorasLivres,
  });

  if (applicationId) {
    batch.update(doc(db, 'applications', applicationId), {
      pchSlots: cleanSlots,
      pchTotalHoras: totalHorasLivres,
      pchAtualizadoEm: serverTimestamp(),
    });
  }

  await batch.commit();
  return { slots: cleanSlots, totalHorasLivres };
}

/**
 * [ETAPA 06] Lista todos os PCHs de um semestre/edição em UMA única consulta.
 * Retorna um mapa { [userId]: slots[] } para cruzamento instantâneo no Mapa de Calor.
 * Pelo firestore.rules, apenas a Banca (isBanca) pode listar esta coleção.
 */
export async function listPchBySemester(semestre) {
  if (!semestre) return {};
  const snap = await getDocs(
    query(collection(db, PCH_COLLECTION), where('semestre', '==', String(semestre)))
  );
  const map = {};
  snap.forEach((d) => {
    const data = d.data();
    if (data?.userId) map[data.userId] = sanitizeSlots(data.slots);
  });
  return map;
}
