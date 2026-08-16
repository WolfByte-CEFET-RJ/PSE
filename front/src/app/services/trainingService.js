import { addDoc, collection, getDocs, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

const trainingsCollection = collection(db, "trainings");

export async function getTrainings() {
  const snapshot = await getDocs(trainingsCollection);
  return snapshot.docs
    .map((document) => ({ id: document.id, ...document.data() }))
    .sort((left, right) => (left.title ?? "").localeCompare(right.title ?? "", "pt-BR"));
}

export async function createTraining({ title, responsible, audience }) {
  const document = await addDoc(trainingsCollection, { title: title.trim(), responsible, audience, createdAt: serverTimestamp() });
  return { id: document.id, title: title.trim(), responsible, audience };
}
