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

import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, serverTimestamp } from 'firebase/firestore';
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

// Dias úteis (exigência mínima semanal de PCH)
export const PCH_WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex'];
export const PCH_WEEKDAY_SET = new Set(PCH_WEEKDAYS);
export const PCH_MIN_WEEKDAY_HOURS = 4;

// Modalidades aceitas por bloco horário da PCH
export const PCH_MODES = {
  PRESENCIAL: 'presencial',
  ONLINE: 'online',
  AMBOS: 'ambos',
};

/** Verifica se o modo do bloco inclui disponibilidade Presencial ('presencial' ou 'ambos'). */
export function hasPresencialMode(mode) {
  return mode === PCH_MODES.PRESENCIAL || mode === PCH_MODES.AMBOS;
}

/** Verifica se o modo do bloco inclui disponibilidade Online ('online' ou 'ambos'). */
export function hasOnlineMode(mode) {
  return mode === PCH_MODES.ONLINE || mode === PCH_MODES.AMBOS;
}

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

/**
 * Normaliza o mapa de modalidades por slot ({ [slotId]: 'presencial' | 'online' | 'ambos' }),
 * mantendo apenas slots válidos presentes em `slots` (documentos legados assumem 'presencial').
 */
export function sanitizeSlotModes(slots = [], slotModes = {}) {
  const cleanSlots = sanitizeSlots(slots);
  const modes = {};
  const raw = slotModes && typeof slotModes === 'object' ? slotModes : {};
  for (const id of cleanSlots) {
    const val = raw[id];
    modes[id] =
      val === PCH_MODES.ONLINE || val === PCH_MODES.AMBOS
        ? val
        : PCH_MODES.PRESENCIAL;
  }
  return modes;
}

/** Conta quantos blocos livres caem em dias úteis (Segunda a Sexta). */
export function countWeekdayHours(slots = []) {
  return sanitizeSlots(slots).filter((slotId) => {
    const dayId = slotId.split('_')[0];
    return PCH_WEEKDAY_SET.has(dayId);
  }).length;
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
  slotModes = {},
  applicationId = null,
}) {
  if (!userId || !semestre) {
    throw new Error('Usuário ou semestre não informado para salvar o PCH.');
  }

  const cleanSemestre = String(semestre).trim();
  const cleanSlots = sanitizeSlots(slots);
  const cleanSlotModes = sanitizeSlotModes(cleanSlots, slotModes);
  const totalHorasLivres = cleanSlots.length;
  const weekdayHours = countWeekdayHours(cleanSlots);

  if (weekdayHours < PCH_MIN_WEEKDAY_HOURS) {
    const err = new Error(
      `Marque pelo menos ${PCH_MIN_WEEKDAY_HOURS} horas livres em dias úteis (Segunda a Sexta). Atual: ${weekdayHours}h.`
    );
    err.code = 'pch/min-weekday-hours';
    throw err;
  }

  let currentStep = 'pch_disponibilidades';
  try {
    // 1. Grade completa em /pch_disponibilidades/{uid}_{semestre}
    await setDoc(doc(db, PCH_COLLECTION, buildPchDocId(userId, cleanSemestre)), {
      userId,
      semestre: cleanSemestre,
      tipoUsuario: tipoUsuario === 'trainee' ? 'trainee' : 'membro',
      equipes: Array.isArray(equipes) ? equipes : [],
      slots: cleanSlots,
      slotModes: cleanSlotModes,
      totalHorasLivres,
      atualizadoEm: serverTimestamp(),
    });

    // 2. Resumo enxuto em /users/{uid}
    currentStep = 'users';
    await updateDoc(doc(db, 'users', userId), {
      ultimoPchSemestre: cleanSemestre,
      pchTotalHoras: totalHorasLivres,
    });

    // 3. Cópia na inscrição (só Trainee) para o Mapa de Calor / Smart Matching
    if (applicationId) {
      currentStep = 'applications';
      await updateDoc(doc(db, 'applications', applicationId), {
        pchSlots: cleanSlots,
        pchSlotModes: cleanSlotModes,
        pchTotalHoras: totalHorasLivres,
        pchAtualizadoEm: serverTimestamp(),
      });
    }
  } catch (err) {
    if (err && typeof err === 'object') {
      err.failedStep = currentStep;
    }
    throw err;
  }

  return { slots: cleanSlots, slotModes: cleanSlotModes, totalHorasLivres, weekdayHours };
}

/**
 * [ETAPA 06] Lista todos os PCHs de um semestre/edição em UMA única consulta.
 * Retorna tanto os slots quanto o mapa de modalidades por usuário ({ slotsByUser, modesByUser }).
 */
export async function listPchWithModesBySemester(semestre) {
  if (!semestre) return { slotsByUser: {}, modesByUser: {} };
  const snap = await getDocs(
    query(collection(db, PCH_COLLECTION), where('semestre', '==', String(semestre)))
  );
  const slotsByUser = {};
  const modesByUser = {};
  snap.forEach((d) => {
    const data = d.data();
    if (data?.userId) {
      const cleanSlots = sanitizeSlots(data.slots);
      slotsByUser[data.userId] = cleanSlots;
      modesByUser[data.userId] = sanitizeSlotModes(cleanSlots, data.slotModes);
    }
  });
  return { slotsByUser, modesByUser };
}

/**
 * [ETAPA 06] Lista todos os PCHs de um semestre/edição em UMA única consulta.
 * Retorna um mapa { [userId]: slots[] } para cruzamento instantâneo no Mapa de Calor.
 * Pelo firestore.rules, apenas a Banca (isBanca) pode listar esta coleção.
 */
export async function listPchBySemester(semestre) {
  const { slotsByUser } = await listPchWithModesBySemester(semestre);
  return slotsByUser;
}

const JS_WEEKDAY_TO_PCH = {
  1: 'seg',
  2: 'ter',
  3: 'qua',
  4: 'qui',
  5: 'sex',
  6: 'sab',
};

function parseSessionDateToPchDay(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();

  let year;
  let month;
  let day;

  // Aceita DD/MM/YYYY (padrão do app) e YYYY-MM-DD (fallback ISO)
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (brMatch) {
    day = Number(brMatch[1]);
    month = Number(brMatch[2]);
    year = Number(brMatch[3]);
  } else if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else {
    return null;
  }

  const dt = new Date(year, month - 1, day);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }

  // Domingo (0) retorna null pois não entra na grade seg..sab da PCH
  return JS_WEEKDAY_TO_PCH[dt.getDay()] ?? null;
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2})(?::(\d{2})|h(\d{2})?)?$/i);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? match[3] ?? 0);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Converte uma sessão de dinâmica ({ date, horaInicio, horaFim, time }) para os IDs de slots PCH (ex: ['seg_09', 'seg_10']).
 * Retorna array vazio para datas inválidas, horários fora da grade ou domingo.
 */
export function getSessionPchSlotIds(sessionData) {
  if (!sessionData) return [];

  const dayKey = parseSessionDateToPchDay(sessionData.date);
  if (!dayKey) return [];

  let startRaw = sessionData.horaInicio;
  let endRaw = sessionData.horaFim;

  // Fallback para sessões legadas ou formatadas apenas no campo "time" (ex: "09:00 - 11:00")
  if (!startRaw && typeof sessionData.time === 'string') {
    const parts = sessionData.time.split(/\s*(?:-|–|—|às|a)\s*/i);
    startRaw = parts[0]?.trim();
    endRaw = endRaw || parts[1]?.trim();
  }

  const startMin = parseTimeToMinutes(startRaw);
  if (startMin === null) return [];

  let endMin = parseTimeToMinutes(endRaw);
  if (endMin === null || endMin <= startMin) {
    endMin = startMin + 60;
  }

  // Mapeia cada bloco horário da grade (08h..21h) que sobrepõe [startMin, endMin)
  const slots = [];
  for (let h = 8; h <= 21; h += 1) {
    const blockStart = h * 60;
    const blockEnd = (h + 1) * 60;
    if (startMin < blockEnd && endMin > blockStart) {
      slots.push(buildSlotId(dayKey, String(h).padStart(2, '0')));
    }
  }

  return sanitizeSlots(slots);
}
