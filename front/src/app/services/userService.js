// ============================================================================
// userService.js
// Serviço de leitura e administração de usuários e vínculos multi-cargo (/users).
//
// POR QUE ESTE ARQUIVO EXISTE?
//   Tira as queries diretas ao Firestore de dentro das telas React (AdminUsersPage),
//   padroniza os campos (ex: garante gravação em `equipes` em vez do antigo `teams`)
//   e centraliza a sincronização entre múltiplos cargos do catálogo e o perfil RBAC.
// ============================================================================

import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { parseSemesterString } from './systemService';
import { normalizeTeamRoot } from './cargosService';

/**
 * Normaliza e remove duplicatas da lista de cargos institucionais vinculados a um usuário.
 */
export function sanitizeCargoLinks(cargosAtivos = []) {
  if (!Array.isArray(cargosAtivos)) return [];

  const mapaUnico = new Map();
  for (const item of cargosAtivos) {
    if (!item || !item.id) continue;
    mapaUnico.set(item.id, {
      id: item.id,
      equipe: normalizeTeamRoot(item.equipe),
      subequipe: item.subequipe ?? '',
      area: item.area ?? '',
      nome: item.nome ?? item.id,
      nivelAcesso: String(item.nivelAcesso ?? 'membro').toLowerCase(),
    });
  }

  return Array.from(mapaUnico.values());
}

/**
 * Extrai as equipes raiz únicas a partir dos cargos selecionados (+ eventuais equipes manuais).
 */
export function extractTeamsFromCargos(cargosAtivos = [], manualTeams = []) {
  const conjunto = new Set();

  for (const item of cargosAtivos) {
    const root = normalizeTeamRoot(item?.equipe);
    if (root) conjunto.add(root);
  }

  if (Array.isArray(manualTeams)) {
    for (const t of manualTeams) {
      const limpa = String(t ?? '').trim();
      if (limpa) conjunto.add(limpa);
    }
  }

  return Array.from(conjunto);
}

/**
 * Converte o documento bruto do Firestore para o formato padronizado usado na interface.
 */
export function formatUserRecord(id, u = {}) {
  const nome = u.nome ?? 'Sem nome';
  const initials =
    nome
      .split(' ')
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'U';

  return {
    id,
    name: nome,
    email: u.email ?? '---',
    matricula: u.matricula ?? '---',
    phone: u.telefone ?? '---',
    initials,
    cargo: u.cargo ?? 'trainee',
    cargosAtivos: sanitizeCargoLinks(u.cargosAtivos),
    teams: Array.isArray(u.equipes) ? u.equipes : [],
    status: u.status ?? 'ativo',
    semestreIngresso: u.semestreIngresso ?? '',
    semestreIngressoIndex: u.semestreIngressoIndex ?? null,
    ultimoPchSemestre: u.ultimoPchSemestre ?? null,
    pchTotalHoras: Number(u.pchTotalHoras ?? 0),
    pcd: Boolean(u.pcd),
    neurodivergente: u.neurodivergente ?? 'Não',
  };
}

/**
 * Busca todos os usuários da plataforma ordenados alfabeticamente por nome.
 */
export async function listAllUsers() {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs
    .map((d) => formatUserRecord(d.id, d.data()))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/**
 * Atualiza dados administrativos, vínculos multi-cargo e semestre de ingresso (exclusivo Admin).
 */
export async function updateUserByAdmin(
  userId,
  { cargo, cargosAtivos = [], manualTeams = [], status, email, telefone, semestreIngresso }
) {
  const cargosLimpos = sanitizeCargoLinks(cargosAtivos);
  const equipesSincronizadas = extractTeamsFromCargos(cargosLimpos, manualTeams);

  // Valida o semestre de ingresso quando preenchido e calcula o índice numérico
  let semestreFormatado = null;
  let semestreIndex = null;
  const rawSemestre = String(semestreIngresso ?? '').trim();

  if (rawSemestre) {
    const parsed = parseSemesterString(rawSemestre);
    if (!parsed) {
      throw new Error('Semestre de ingresso inválido. Use o padrão AAAA.1 ou AAAA.2 (ex: 2026.2).');
    }
    semestreFormatado = parsed.semestreAtivo;
    semestreIndex = parsed.semestreIndex;
  }

  const payload = {
    cargo,
    cargosAtivos: cargosLimpos,
    equipes: equipesSincronizadas, // Corrige o bug antigo que gravava no campo errado ('teams')
    status,
    email: String(email ?? '').trim(),
    telefone: String(telefone ?? '').trim(),
    semestreIngresso: semestreFormatado,
    semestreIngressoIndex: semestreIndex,
  };

  await updateDoc(doc(db, 'users', userId), payload);

  return {
    cargo: payload.cargo,
    cargosAtivos: payload.cargosAtivos,
    teams: payload.equipes,
    status: payload.status,
    email: payload.email,
    phone: payload.telefone,
    semestreIngresso: payload.semestreIngresso ?? '',
    semestreIngressoIndex: payload.semestreIngressoIndex,
  };
}

/**
 * Alterna rapidamente o status cadastral da conta entre 'ativo' e 'inativo'.
 */
export async function toggleUserAccountStatus(userId, currentStatus) {
  const novoStatus = currentStatus === 'ativo' ? 'inativo' : 'ativo';
  await updateDoc(doc(db, 'users', userId), { status: novoStatus });
  return novoStatus;
}

