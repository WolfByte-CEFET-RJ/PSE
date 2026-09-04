import { collection, query, where, getDocs, addDoc, updateDoc, doc, serverTimestamp, getDoc } from "firebase/firestore";
import { db } from "./firebase";

// Busca o processo seletivo atualmente ativo (se houver)
export async function getActivePse() {
  const q = query(collection(db, "pse_editions"), where("status", "==", "active"));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docRef = snap.docs[0];
  return { id: docRef.id, ...docRef.data() };
}

// Inicia um novo processo seletivo calculando a edição com base na data (mês 6+ = .2, senão .1)
export async function startPse() {
  const today = new Date();
  const year = String(today.getFullYear()).slice(2);
  const month = today.getMonth() + 1; // 1 a 12
  const semester = month >= 6 ? "2" : "1";
  const edition = `${year}.${semester}`;

  // Datas padrão começam hoje com intervalos de 1 semana
  const nextWeek = (weeks) => {
    const d = new Date(today);
    d.setDate(d.getDate() + weeks * 7);
    return d.toISOString().split("T")[0];
  };

  const defaultSchedule = [
    { id: "inscricao", title: "Inscrição", deadlineDate: nextWeek(1), deadlineTime: "23:59" },
    { id: "dinamica", title: "Dinâmica em grupo", deadlineDate: nextWeek(2), deadlineTime: "23:59" },
    { id: "entrevista", title: "Entrevista", deadlineDate: nextWeek(3), deadlineTime: "23:59" },
    { id: "case", title: "Case", deadlineDate: nextWeek(4), deadlineTime: "23:59" },
  ];

  const payload = {
    edition: edition,
    status: "active",
    controlMode: "automatico",
    activeStageId: "inscricao",
    schedule: defaultSchedule,
    startedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, "pse_editions"), payload);
  return { id: docRef.id, ...payload };
}

// Atualiza configurações do processo atual (cronograma, fase manual, modo)
export async function updatePseConfig(id, data) {
  const ref = doc(db, "pse_editions", id);
  await updateDoc(ref, {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

// Encerra oficialmente o PSE atual
export async function closePse(id) {
  const ref = doc(db, "pse_editions", id);
  await updateDoc(ref, {
    status: "closed",
    closedAt: serverTimestamp(),
  });
  // Futuramente, a lógica de limpeza de coleções e gravação em usuários será acionada aqui ou via Cloud Functions
}
