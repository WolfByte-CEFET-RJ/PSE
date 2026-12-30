import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  query,
  where,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import { getCargosCatalog } from './cargosService';
import { extractTeamsFromCargos, sanitizeCargoLinks } from './userService';
import { resolveInitialTraineeCargo } from '../config/pseTeams';
import { buildPchDocId, sanitizeSlots } from './pchService';
import { getDefaultSemesterFromDate, parseSemesterString } from './systemService';
import { buildEditionFilters } from './pseService';
import { getPseTeamOptionLabel } from '../config/pseTeams';

const APPS_COL = 'applications';
const USERS_COL = 'users';

// --- CRUD Básico de Inscrições ---

export async function getApplicationsByEdition(edition) {
  const q = query(collection(db, APPS_COL), where('edition', '==', edition));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateApplicationStatus(appId, status, observacaoGestor = '') {
  const ref = doc(db, APPS_COL, appId);
  // DIDÁTICO: Remove observacaoGestor do documento principal (visível ao próprio candidato)
  // e salva anotações internas exclusivamente na subcoleção privada da banca (/private/notes).
  await updateDoc(ref, { status, observacaoGestor: deleteField() });
  if (observacaoGestor) {
    await setDoc(
      doc(db, APPS_COL, appId, 'private', 'notes'),
      { geral: observacaoGestor, atualizadoEm: serverTimestamp() },
      { merge: true }
    );
  }
}

// --- Anotações Internas da Banca (privadas) ---
// DIDÁTICO: O candidato tem permissão de LER a própria inscrição (applications/{appId}).
// Por isso, anotações internas da gestão NÃO podem ficar no documento principal: qualquer
// candidato veria a observação pela aba Network (F12). Guardamos em applications/{appId}/private/notes,
// que pelas Security Rules só a Banca consegue ler.

/**
 * Busca as anotações privadas de uma inscrição. Retorna {} se não existir ou sem permissão.
 */
export async function getManagerNotes(appId) {
  if (!appId) return {};
  try {
    const snap = await getDoc(doc(db, APPS_COL, appId, 'private', 'notes'));
    return snap.exists() ? snap.data() : {};
  } catch (_err) {
    return {};
  }
}

/**
 * Salva a anotação de uma etapa ('dinamica' | 'entrevista' | 'case') e remove a versão
 * antiga (legada) que ficava exposta no documento principal da inscrição.
 */
export async function saveManagerNote(appId, stage, text) {
  await setDoc(
    doc(db, APPS_COL, appId, 'private', 'notes'),
    { [stage]: text, atualizadoEm: serverTimestamp() },
    { merge: true }
  );

  // DIDÁTICO: Migração automática — apaga o campo legado visível ao candidato
  try {
    await updateDoc(doc(db, APPS_COL, appId), { observacaoGestor: deleteField() });
  } catch (_err) { /* ignora se não existir */ }

  if (stage === 'dinamica') {
    try {
      await updateDoc(doc(db, APPS_COL, appId), { 'historicoEtapas.dinamica.observacaoGestor': deleteField() });
    } catch (_err) { /* ignora se não existir */ }
  }
}

// --- Funções Especiais ---

/**
 * Avança todos os candidatos com status 'aprovado' da etapa atual para a próxima.
 */
export async function avancarEtapa(edition, etapaAtual, proximaEtapa) {
  const q = query(
    collection(db, APPS_COL),
    where('edition', '==', edition),
    where('etapaAtual', '==', etapaAtual),
    where('status', '==', 'aprovado')
  );

  const snap = await getDocs(q);
  if (snap.empty) return 0;

  const batch = writeBatch(db);
  let count = 0;

  snap.forEach((document) => {
    batch.update(document.ref, {
      etapaAtual: proximaEtapa,
      status: 'pendente', // Reseta o status para a nova etapa
      [`historicoEtapas.${etapaAtual}`]: {
        status: 'aprovado',
        avancouEm: new Date(),
      }
    });
    count++;
  });

  await batch.commit();
  return count;
}

const BATCH_CHUNK_LIMIT = 400;

/**
 * Executa operações de escrita/deleção em lotes de até 400 itens,
 * evitando estourar o limite máximo de 500 operações por batch do Firestore.
 */
async function commitOperationsInChunks(operations = []) {
  for (let i = 0; i < operations.length; i += BATCH_CHUNK_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_CHUNK_LIMIT);
    const batch = writeBatch(db);
    for (const op of chunk) {
      if (op.type === 'set') batch.set(op.ref, op.data, { merge: true });
      else if (op.type === 'update') batch.update(op.ref, op.data);
      else if (op.type === 'delete') batch.delete(op.ref);
    }
    await batch.commit();
  }
}

/**
 * Resolve o cargo de Membro correspondente à equipe/subequipe aprovada no PSE
 * usando o catálogo `/config/cargos` (com fallback seguro se não houver item específico).
 */
function resolvePromotedMemberCargo(catalogCargos = [], equipeDesejada) {
  const { equipe, subequipe } = resolveInitialTraineeCargo(equipeDesejada);
  const memberCargos = catalogCargos.filter(
    (c) => c.equipe === equipe && String(c.nivelAcesso ?? '').toLowerCase() === 'membro'
  );

  const exactMatch =
    memberCargos.find(
      (c) => String(c.subequipe ?? '').trim().toLowerCase() === String(subequipe ?? '').trim().toLowerCase()
    ) ?? memberCargos[0];

  if (exactMatch) {
    return {
      equipe,
      cargoItem: {
        id: exactMatch.id,
        equipe: exactMatch.equipe,
        subequipe: exactMatch.subequipe || subequipe || 'Geral',
        area: exactMatch.area || 'Geral',
        nome: exactMatch.nome || 'Membro',
        nivelAcesso: 'membro',
      },
    };
  }

  return {
    equipe,
    cargoItem: {
      id: equipe === 'RAS' ? 'RAS-TEC-GER-MEM' : 'CS-TEC-GER-MEM',
      equipe,
      subequipe: subequipe || 'Geral',
      area: 'Geral',
      nome: 'Membro',
      nivelAcesso: 'membro',
    },
  };
}

const STAGE_ORDER = ['inscricao', 'dinamica', 'entrevista', 'case'];
const STAGE_LABELS = {
  inscricao: '1. Inscrição',
  dinamica: '2. Dinâmica em grupo',
  entrevista: '3. Entrevista',
  case: '4. Case',
};

/**
 * Monta o resumo consolidado (métricas, equipes e funil) a partir de inscrições
 * ou registros de `pseHistory` para arquivar em `pse_editions/{id}` antes da limpeza LGPD.
 */
export function buildEditionSummaryFromEntries(entries = []) {
  const totalInscritos = entries.length;
  let totalAprovados = 0;
  let totalReprovados = 0;
  let totalDesistentes = 0;
  const teamsSet = new Set();

  entries.forEach((entry) => {
    const status = String(entry.status ?? '').toLowerCase();
    const lastStage = entry.lastStage ?? entry.etapaAtual ?? 'inscricao';
    if (status === 'aprovado' && lastStage === 'case') totalAprovados += 1;
    else if (status === 'reprovado') totalReprovados += 1;
    else if (status === 'desistiu') totalDesistentes += 1;

    const rawTeam = entry.team ?? entry.equipeDesejada;
    if (rawTeam && rawTeam !== '---') {
      teamsSet.add(getPseTeamOptionLabel(rawTeam));
    }
  });

  const funnel = STAGE_ORDER.map((stageKey, idx) => {
    const reached = entries.filter((entry) => {
      const stageIdx = STAGE_ORDER.indexOf(entry.lastStage ?? entry.etapaAtual ?? 'inscricao');
      return stageIdx >= idx;
    });
    const total = reached.length;
    const reprovados = reached.filter(
      (entry) =>
        (entry.lastStage ?? entry.etapaAtual ?? 'inscricao') === stageKey &&
        String(entry.status ?? '').toLowerCase() === 'reprovado'
    ).length;
    const desistentes = reached.filter(
      (entry) =>
        (entry.lastStage ?? entry.etapaAtual ?? 'inscricao') === stageKey &&
        String(entry.status ?? '').toLowerCase() === 'desistiu'
    ).length;
    const retidos = reached.filter((entry) => {
      const stageIdx = STAGE_ORDER.indexOf(entry.lastStage ?? entry.etapaAtual ?? 'inscricao');
      if (stageIdx > idx) return true;
      return stageKey === 'case' && String(entry.status ?? '').toLowerCase() === 'aprovado';
    }).length;
    const pct = total > 0 ? `${((retidos / total) * 100).toFixed(1)}%` : '0%';

    return {
      etapa: STAGE_LABELS[stageKey],
      total,
      retidos,
      reprovados,
      desistentes,
      pct,
    };
  });

  return {
    totalInscritos,
    totalAprovados,
    totalReprovados,
    totalDesistentes,
    equipesParticipantes: Array.from(teamsSet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
    funnel,
  };
}

/**
 * [ETAPA 07] Fecha o PSE, realiza a posse completa dos aprovados no Case,
 * grava o histórico enxuto (`pseHistory`) e executa a limpeza LGPD de coleções temporárias.
 */
export async function fecharPSE(edition, { activeSemester = '' } = {}) {
  const parsedSemestre =
    parseSemesterString(activeSemester) ||
    parseSemesterString(edition) ||
    parseSemesterString(getDefaultSemesterFromDate());
  const semestreIngresso = parsedSemestre.semestreAtivo;
  const semestreIngressoIndex = parsedSemestre.semestreIndex;

  const catalog = await getCargosCatalog();
  const catalogCargos = catalog?.cargos ?? [];

  const editionFilters = buildEditionFilters(edition);
  const editionFiltersSet = new Set(editionFilters.map((v) => String(v).trim()));
  const operations = [];
  const closedCandidateIds = new Set();
  const closedSlotIds = new Set();
  const summaryEntries = [];
  let promotedCount = 0;
  let blockedCount = 0;

  // 1. Posse de aprovados / bloqueio de reprovados + histórico enxuto em /users
  const appsSnap = await getDocs(
    query(collection(db, APPS_COL), where('edition', 'in', editionFilters))
  );

  for (const applicationDoc of appsSnap.docs) {
    const appData = applicationDoc.data();
    summaryEntries.push({
      status: appData.status,
      lastStage: appData.etapaAtual,
      team: appData.equipeDesejada,
    });
    if (appData.userId) closedCandidateIds.add(appData.userId);
    closedCandidateIds.add(applicationDoc.id);

    const userRef = doc(db, USERS_COL, appData.userId);
    const userSnap = await getDoc(userRef);

    if (userSnap.exists()) {
      const userData = userSnap.data();
      const currentHistory = Array.isArray(userData.pseHistory) ? userData.pseHistory : [];
      const newHistoryItem = {
        edition: appData.edition,
        status: appData.status,
        lastStage: appData.etapaAtual,
        team: appData.equipeDesejada,
      };

      const updateData = {
        pseHistory: [...currentHistory, newHistoryItem],
      };

      // Aprovado na etapa final ('case') -> Posse completa como Membro Ativo
      if (appData.status === 'aprovado' && appData.etapaAtual === 'case') {
        const { equipe, cargoItem } = resolvePromotedMemberCargo(
          catalogCargos,
          appData.equipeDesejada
        );
        const existingNonTrainee = sanitizeCargoLinks(userData.cargosAtivos).filter(
          (c) => String(c.nivelAcesso).toLowerCase() !== 'trainee'
        );
        const promotedCargos = sanitizeCargoLinks([...existingNonTrainee, cargoItem]);
        const promotedTeams = extractTeamsFromCargos(promotedCargos, [equipe]);

        updateData.cargo = 'membro';
        updateData.status = 'ativo';
        updateData.pseStatus = deleteField();
        updateData.semestreIngresso = semestreIngresso;
        updateData.semestreIngressoIndex = semestreIngressoIndex;
        updateData.cargosAtivos = promotedCargos;
        updateData.equipes = promotedTeams;

        // Preserva/sincroniza os horários livres preenchidos no PSE para a ficha de membro
        const cleanPchSlots = sanitizeSlots(appData.pchSlots ?? []);
        if (cleanPchSlots.length > 0) {
          updateData.ultimoPchSemestre = semestreIngresso;
          updateData.pchTotalHoras = cleanPchSlots.length;
          operations.push({
            type: 'set',
            ref: doc(db, 'pch_disponibilidades', buildPchDocId(appData.userId, semestreIngresso)),
            data: {
              userId: appData.userId,
              semestre: semestreIngresso,
              tipoUsuario: 'membro',
              equipes: promotedTeams,
              slots: cleanPchSlots,
              totalHorasLivres: cleanPchSlots.length,
              atualizadoEm: serverTimestamp(),
            },
          });
        }

        promotedCount += 1;
      } else if (!userData.cargo || userData.cargo === 'trainee') {
        // Não aprovado / desistente tem conta bloqueada (nunca bloqueia membro interno por acidente)
        updateData.pseStatus = 'bloqueado';
        blockedCount += 1;
      }

      operations.push({ type: 'update', ref: userRef, data: updateData });
    }

    // Remove a inscrição temporária e as anotações privadas da banca
    operations.push({ type: 'delete', ref: doc(db, APPS_COL, applicationDoc.id, 'private', 'notes') });
    operations.push({ type: 'delete', ref: applicationDoc.ref });
  }

  // 2. Limpar Avaliações da Dinâmica em Grupo (edição normalizada: string 4 dígitos, 2 dígitos e legado)
  const dynEvalSnap = await getDocs(
    query(collection(db, 'dynamic_evaluations'), where('edition', 'in', editionFilters))
  );
  dynEvalSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

  // 3. Limpar Sessões de Dinâmica e Subcoleções (groups / attendance)
  const dynSessSnap = await getDocs(
    query(collection(db, 'dynamic_sessions'), where('edition', 'in', editionFilters))
  );
  for (const sessionDoc of dynSessSnap.docs) {
    const groupsSnap = await getDocs(collection(db, `dynamic_sessions/${sessionDoc.id}/groups`));
    groupsSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

    const attendanceSnap = await getDocs(collection(db, `dynamic_sessions/${sessionDoc.id}/attendance`));
    attendanceSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

    operations.push({ type: 'delete', ref: sessionDoc.ref });
  }

  // 4. Limpar Slots de Entrevista e links privados (/private/access)
  const intSessSnap = await getDocs(
    query(collection(db, 'interview_slots'), where('edition', 'in', editionFilters))
  );
  intSessSnap.forEach((d) => {
    closedSlotIds.add(d.id);
    operations.push({ type: 'delete', ref: doc(db, 'interview_slots', d.id, 'private', 'access') });
    operations.push({ type: 'delete', ref: d.ref });
  });

  // 5. [ETAPA 07 - LGPD] Limpar solicitações de remarcação, intenções, eventos temporários e avaliações
  const reschedSnap = await getDocs(
    query(collection(db, 'reschedule_requests'), where('edition', 'in', editionFilters))
  );
  reschedSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

  // Remove intenções temporárias de avaliadores e eventos de entrevista publicados na agenda da edição
  const intIntentionsSnap = await getDocs(
    query(collection(db, 'interview_intentions'), where('edition', 'in', editionFilters))
  );
  intIntentionsSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

  const agendaEditionSnap = await getDocs(
    query(collection(db, 'agenda_events'), where('edition', 'in', editionFilters))
  );
  agendaEditionSnap.forEach((d) => operations.push({ type: 'delete', ref: d.ref }));

  const intEvalSnap = await getDocs(collection(db, 'interview_evaluations'));
  intEvalSnap.forEach((d) => {
    const ev = d.data();
    if (
      editionFiltersSet.has(String(ev.edition ?? '').trim()) ||
      (ev.slotId && closedSlotIds.has(ev.slotId)) ||
      (ev.candidateId && closedCandidateIds.has(ev.candidateId))
    ) {
      operations.push({ type: 'delete', ref: d.ref });
    }
  });

  await commitOperationsInChunks(operations);

  return {
    promotedCount,
    blockedCount,
    cleanedCount: operations.length,
    semestreIngresso,
    summary: buildEditionSummaryFromEntries(summaryEntries),
  };
}
