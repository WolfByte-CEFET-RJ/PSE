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

const SESSIONS_COL = 'dynamic_sessions';
const EVALUATIONS_COL = 'dynamic_evaluations';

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
