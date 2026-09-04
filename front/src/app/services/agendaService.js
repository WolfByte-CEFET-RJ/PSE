import { collection, query, getDocs, addDoc, updateDoc, doc, serverTimestamp, deleteDoc } from "firebase/firestore";
import { db } from "./firebase";

export async function getAgendaEvents() {
  const q = query(collection(db, "agenda_events"));
  const snap = await getDocs(q);
  return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function createAgendaEvent(eventData) {
  const docRef = await addDoc(collection(db, "agenda_events"), {
    ...eventData,
    createdAt: serverTimestamp(),
  });
  return { id: docRef.id, ...eventData };
}

export async function updateAgendaEvent(id, eventData) {
  const docRef = doc(db, "agenda_events", id);
  await updateDoc(docRef, {
    ...eventData,
    updatedAt: serverTimestamp(),
  });
  return { id, ...eventData };
}

export async function deleteAgendaEvent(id) {
  const docRef = doc(db, "agenda_events", id);
  await deleteDoc(docRef);
}
