import {
  collection,
  doc,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';
import { extractSlotTimes, normalizeDateKey, timesOverlap } from './interviewService';

const SESSIONS_COL = 'dynamic_sessions';
const EVALUATIONS_COL = 'dynamic_evaluations';
const CRITERIA_COL = 'dynamic_criteria';

// DIDÁTICO: Critérios numéricos padrão (escala 0 a 5) usados enquanto nenhum critério
// personalizado tiver sido alterado no CRUD ou quando o gestor clicar em "Restaurar Padrões".
export const DEFAULT_DYNAMIC_CRITERIA = [
  {
    id: 'comunicacao',
    legacyKey: 'comunicacao',
    title: 'Comunicação e Oratória',
    description: 'Clareza ao expressar ideias e ouvir outros.',
    defaultScore: 4,
    order: 1,
    isDefaultSeed: true,
  },
  {
    id: 'lideranca',
    legacyKey: 'lideranca',
    title: 'Liderança e Proatividade',
    description: 'Iniciativa para conduzir tarefas no grupo.',
    defaultScore: 3,
    order: 2,
    isDefaultSeed: true,
  },
  {
    id: 'trabalhoEquipe',
    legacyKey: 'trabalhoEquipe',
    title: 'Trabalho em Equipe',
    description: 'Colaboração e empatia com os colegas.',
    defaultScore: 5,
    order: 3,
    isDefaultSeed: true,
  },
  {
    id: 'resolucaoProblemas',
    legacyKey: 'resolucaoProblemas',
    title: 'Resolução de Problemas',
    description: 'Raciocínio lógico e criatividade técnica.',
    defaultScore: 4,
    order: 4,
    isDefaultSeed: true,
  },
];

function clampScore0to5(val, fallback = 4) {
  const num = Number(val);
  if (Number.isNaN(num)) return fallback;
  return Math.min(5, Math.max(0, Math.round(num)));
}

/**
 * DIDÁTICO: Lista os critérios numéricos (0 a 5) da Dinâmica em Grupo ordenados.
 * Se a coleção `dynamic_criteria` ainda estiver vazia (ou sem permissão antes do deploy das rules),
 * devolve os 4 critérios padrão sem quebrar a avaliação ao vivo.
 */
export async function getDynamicCriteria() {
  try {
    const snap = await getDocs(collection(db, CRITERIA_COL));
    if (snap.empty) {
      return DEFAULT_DYNAMIC_CRITERIA.map((item) => ({ ...item }));
    }
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data(), isDefaultSeed: false }))
      .sort((a, b) => Number(a.order ?? 999) - Number(b.order ?? 999));
  } catch (_err) {
    return DEFAULT_DYNAMIC_CRITERIA.map((item) => ({ ...item }));
  }
}

/**
 * DIDÁTICO: Materializa os 4 critérios padrão no Firestore apenas na 1ª vez que o Gestor
 * editar/adicionar/remover critérios, garantindo que os demais critérios padrão não sumam.
 */
async function ensureDynamicCriteriaSeeded() {
  const snap = await getDocs(collection(db, CRITERIA_COL));
  if (!snap.empty) return snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const batch = writeBatch(db);
  DEFAULT_DYNAMIC_CRITERIA.forEach((item, idx) => {
    const ref = doc(db, CRITERIA_COL, item.id);
    batch.set(ref, {
      title: item.title,
      description: item.description,
      legacyKey: item.legacyKey,
      defaultScore: clampScore0to5(item.defaultScore, 4),
      order: idx + 1,
      atualizadoEm: serverTimestamp(),
    });
  });
  await batch.commit();

  const seededSnap = await getDocs(collection(db, CRITERIA_COL));
  return seededSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function createDynamicCriterion({ title, description = '', defaultScore = 4 }) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    throw new Error('Informe o nome do critério.');
  }

  const existing = await ensureDynamicCriteriaSeeded();
  const maxOrder = existing.reduce((max, c) => Math.max(max, Number(c.order ?? 0)), 0);
  const payload = {
    title: cleanTitle,
    description: String(description || '').trim(),
    defaultScore: clampScore0to5(defaultScore, 4),
    order: maxOrder + 1,
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, CRITERIA_COL), payload);
  return { id: docRef.id, ...payload, isDefaultSeed: false };
}

export async function updateDynamicCriterion(criterionId, updates = {}) {
  if (!criterionId) throw new Error('ID do critério não informado.');
  await ensureDynamicCriteriaSeeded();

  const payload = {
    atualizadoEm: serverTimestamp(),
  };
  if (updates.title !== undefined) {
    const cleanTitle = String(updates.title || '').trim();
    if (!cleanTitle) throw new Error('O nome do critério não pode ficar vazio.');
    payload.title = cleanTitle;
  }
  if (updates.description !== undefined) {
    payload.description = String(updates.description || '').trim();
  }
  if (updates.defaultScore !== undefined) {
    payload.defaultScore = clampScore0to5(updates.defaultScore, 4);
  }
  if (updates.order !== undefined) {
    payload.order = Number(updates.order);
  }

  await updateDoc(doc(db, CRITERIA_COL, criterionId), payload);
}

export async function deleteDynamicCriterion(criterionId) {
  if (!criterionId) throw new Error('ID do critério não informado.');
  const existing = await ensureDynamicCriteriaSeeded();
  if (existing.length <= 1) {
    throw new Error('Mantenha pelo menos 1 critério ativo na ficha de avaliação.');
  }
  await deleteDoc(doc(db, CRITERIA_COL, criterionId));
}

export async function reorderDynamicCriteria(orderedCriteria = []) {
  if (!Array.isArray(orderedCriteria) || orderedCriteria.length === 0) return;
  await ensureDynamicCriteriaSeeded();
  const batch = writeBatch(db);
  orderedCriteria.forEach((item, index) => {
    if (!item?.id) return;
    batch.update(doc(db, CRITERIA_COL, item.id), {
      order: index + 1,
      atualizadoEm: serverTimestamp(),
    });
  });
  await batch.commit();
}

export async function restoreDefaultDynamicCriteria() {
  const snap = await getDocs(collection(db, CRITERIA_COL));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));

  DEFAULT_DYNAMIC_CRITERIA.forEach((item, idx) => {
    batch.set(doc(db, CRITERIA_COL, item.id), {
      title: item.title,
      description: item.description,
      legacyKey: item.legacyKey,
      defaultScore: clampScore0to5(item.defaultScore, 4),
      order: idx + 1,
      atualizadoEm: serverTimestamp(),
    });
  });
  await batch.commit();
  return getDynamicCriteria();
}

/**
 * DIDÁTICO: Extrai as notas individuais por critério e a média final (0 a 5) de uma avaliação,
 * funcionando tanto para o novo formato dinâmico (`criteriaScores`) quanto para avaliações antigas.
 */
export function extractDynamicEvaluationBreakdown(evData = {}) {
  if (Array.isArray(evData?.criteriaScores) && evData.criteriaScores.length > 0) {
    const items = evData.criteriaScores.map((item, idx) => ({
      id: item.id || `crit_${idx}`,
      title: item.title || `Critério ${idx + 1}`,
      score: Number(item.score ?? 0),
    }));
    const rawAvg =
      items.reduce((sum, item) => sum + Number(item.score || 0), 0) / items.length;
    const finalVal = Number(evData.notaFinal ?? evData.finalScore ?? rawAvg);
    return {
      items,
      average: Number(finalVal.toFixed(1)),
    };
  }

  const legacyItems = DEFAULT_DYNAMIC_CRITERIA.map((def) => ({
    id: def.id,
    title: def.title,
    score: Number(evData?.[def.legacyKey] ?? 0),
  }));
  const legacyAvg =
    legacyItems.reduce((sum, item) => sum + item.score, 0) / legacyItems.length;
  const finalVal = Number(evData?.notaFinal ?? evData?.finalScore ?? legacyAvg);

  return {
    items: legacyItems,
    average: Number(finalVal.toFixed(1)),
  };
}

/**
 * DIDÁTICO: Procura se já existe outra sessão de dinâmica na MESMA sala,
 * no mesmo dia e com horário sobreposto (1 dinâmica por sala/horário).
 */
export function findDynamicRoomTimeConflict(
  sessions = [],
  dateStr,
  horaInicio,
  horaFim,
  roomName,
  excludeSessionId = null
) {
  if (!dateStr || !horaInicio || !horaFim || !roomName) return null;
  const targetDate = normalizeDateKey(dateStr);
  const targetRoom = String(roomName).trim().toLowerCase();
  if (!targetDate || !targetRoom) return null;

  return (
    sessions.find((sess) => {
      if (excludeSessionId && sess.id === excludeSessionId) return false;
      const sessDate = normalizeDateKey(sess.date || sess.data || sess.dateIso);
      if (sessDate !== targetDate) return false;
      const sessRoom = String(sess.local || sess.location || '').trim().toLowerCase();
      if (sessRoom !== targetRoom) return false;
      const { startMin, endMin } = extractSlotTimes(sess);
      return timesOverlap(horaInicio, horaFim, startMin, endMin);
    }) || null
  );
}

// --- Sessões ---

export async function createSession(data, uid) {
  return await addDoc(collection(db, SESSIONS_COL), {
    ...data,
    status: data.status || 'agendada',
    inscritosCount: 0,
    criadoPor: uid,
    criadoEm: serverTimestamp(),
  });
}

export async function getSessionsByEdition(edition) {
  const q = query(collection(db, SESSIONS_COL), where('edition', '==', edition));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateSession(sessionId, data) {
  const ref = doc(db, SESSIONS_COL, sessionId);
  await updateDoc(ref, data);
}

export async function deleteSession(sessionId) {
  const ref = doc(db, SESSIONS_COL, sessionId);
  await deleteDoc(ref);
}

/**
 * DIDÁTICO: No Firestore, apagar o documento pai (`dynamic_sessions/{id}`) NÃO apaga
 * automaticamente as subcoleções (`groups` e `attendance`). Por isso limpamos todas as
 * subcoleções primeiro em lotes e depois excluímos a sessão principal.
 */
export async function deleteDynamicSessionCascade(sessionId) {
  if (!sessionId) {
    throw new Error('ID da dinâmica não informado para exclusão.');
  }

  const [groupsSnap, attendanceSnap] = await Promise.all([
    getDocs(collection(db, `${SESSIONS_COL}/${sessionId}/groups`)),
    getDocs(collection(db, `${SESSIONS_COL}/${sessionId}/attendance`)),
  ]);

  const removedTraineeIds = [];
  const refsToDelete = [];

  groupsSnap.forEach((d) => refsToDelete.push(d.ref));
  attendanceSnap.forEach((d) => {
    const data = d.data();
    if (data?.tipo === 'trainee' && data?.statusRemarcacao !== 'remarcado') {
      removedTraineeIds.push(data.userId || d.id);
    }
    refsToDelete.push(d.ref);
  });
  refsToDelete.push(doc(db, SESSIONS_COL, sessionId));

  const CHUNK_LIMIT = 400;
  for (let i = 0; i < refsToDelete.length; i += CHUNK_LIMIT) {
    const chunk = refsToDelete.slice(i, i + CHUNK_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }

  return {
    removedTraineeIds: Array.from(new Set(removedTraineeIds.filter(Boolean))),
  };
}

// --- Grupos ---

export async function createGroup(sessionId, data) {
  const colRef = collection(db, `${SESSIONS_COL}/${sessionId}/groups`);
  return await addDoc(colRef, data);
}

export async function getGroups(sessionId) {
  const snap = await getDocs(collection(db, `${SESSIONS_COL}/${sessionId}/groups`));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Chamada (Attendance) ---

export async function registerAttendance(sessionId, userId, tipo, presente) {
  const ref = doc(db, `${SESSIONS_COL}/${sessionId}/attendance`, userId);
  await setDoc(ref, {
    userId,
    tipo,
    presente,
    registradoEm: serverTimestamp()
  });
}

export async function getAttendance(sessionId) {
  const snap = await getDocs(collection(db, `${SESSIONS_COL}/${sessionId}/attendance`));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Avaliações ---

export async function createEvaluation(data) {
  if (!data?.sessionId || !data?.candidateId || !data?.avaliadoPor) {
    throw new Error('sessionId, candidateId e avaliadoPor são obrigatórios para salvar avaliação.');
  }
  const evalId = `${data.sessionId}_${data.candidateId}_${data.avaliadoPor}`;
  const evalRef = doc(db, EVALUATIONS_COL, evalId);
  await setDoc(
    evalRef,
    {
      ...data,
      avaliadoEm: serverTimestamp(),
    },
    { merge: true }
  );
  return evalRef;
}

export async function getEvaluationsBySession(sessionId) {
  const q = query(collection(db, EVALUATIONS_COL), where('sessionId', '==', sessionId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
