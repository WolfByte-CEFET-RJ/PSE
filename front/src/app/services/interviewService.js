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
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase';

const SLOTS_COL = 'interview_slots';
const EVALUATIONS_COL = 'interview_evaluations';
const TEMPLATES_COL = 'interview_templates';

// --- Slots de Entrevista ---

export async function createInterviewSlot(data, uid) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  return await addDoc(collection(db, SLOTS_COL), {
    ...sanitized,
    status: sanitized.status || 'agendada',
    criadoPor: uid || null,
    criadoEm: serverTimestamp(),
  });
}

export async function getInterviewSlotsByEdition(edition) {
  const editionStr = String(edition);
  const editionNum = Number(edition);
  const searchValues = Array.from(new Set([edition, editionStr, !isNaN(editionNum) ? editionNum : null].filter(Boolean)));
  const q = query(collection(db, SLOTS_COL), where('edition', 'in', searchValues));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function updateInterviewSlot(slotId, data) {
  const ref = doc(db, SLOTS_COL, slotId);
  await updateDoc(ref, data);
}

export async function deleteInterviewSlot(slotId) {
  const ref = doc(db, SLOTS_COL, slotId);
  await deleteDoc(ref);
}

// --- Avaliações ---

export async function createInterviewEvaluation(data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  return await addDoc(collection(db, EVALUATIONS_COL), {
    ...sanitized,
    avaliadoEm: serverTimestamp()
  });
}

export async function getEvaluationsByCandidate(candidateId) {
  const q = query(collection(db, EVALUATIONS_COL), where('candidateId', '==', candidateId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Templates / Perguntas da Entrevista ---

export async function getTemplates(edition) {
  try {
    const snap = await getDocs(collection(db, TEMPLATES_COL));
    const all = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (edition) {
      const filtered = all.filter(d => !d.edition || String(d.edition) === String(edition));
      return filtered.length > 0 ? filtered : all;
    }
    return all;
  } catch (err) {
    console.warn('[interviewService] Erro ao carregar templates:', err);
    return [];
  }
}

export async function createTemplateQuestion(data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  return await addDoc(collection(db, TEMPLATES_COL), {
    ...sanitized,
    criadoEm: serverTimestamp()
  });
}

export async function updateTemplateQuestion(questionId, data) {
  const sanitized = Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, v === undefined ? null : v])
  );
  const ref = doc(db, TEMPLATES_COL, questionId);
  await updateDoc(ref, {
    ...sanitized,
    atualizadoEm: serverTimestamp()
  });
}

export async function deleteTemplateQuestion(questionId) {
  const ref = doc(db, TEMPLATES_COL, questionId);
  await deleteDoc(ref);
}

