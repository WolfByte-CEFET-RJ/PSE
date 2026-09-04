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
  return await addDoc(collection(db, SLOTS_COL), {
    ...data,
    status: data.status || 'agendada',
    criadoPor: uid,
    criadoEm: serverTimestamp(),
  });
}

export async function getInterviewSlotsByEdition(edition) {
  const q = query(collection(db, SLOTS_COL), where('edition', '==', edition));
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
  return await addDoc(collection(db, EVALUATIONS_COL), {
    ...data,
    avaliadoEm: serverTimestamp()
  });
}

export async function getEvaluationsByCandidate(candidateId) {
  const q = query(collection(db, EVALUATIONS_COL), where('candidateId', '==', candidateId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// --- Templates ---

export async function getTemplates() {
  const snap = await getDocs(collection(db, TEMPLATES_COL));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
