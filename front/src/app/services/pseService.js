import { collection, query, where, getDocs, addDoc, updateDoc, doc, serverTimestamp, getDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

// Busca o processo seletivo atualmente ativo (se houver)
export async function getActivePse() {
  const q = query(collection(db, "pse_editions"), where("status", "==", "active"));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docRef = snap.docs[0];
  return { id: docRef.id, ...docRef.data() };
}

// Inicia um novo processo seletivo
export async function startPse(nome, edition) {
  const today = new Date();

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
    nome: nome,
    edition: edition,
    status: "active",
    controlMode: "manual", // O sistema opera exclusivamente no modo manual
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

// Atualiza o nome e edição do PSE, e faz batch update em todas as inscrições caso a edição mude
export async function updatePseTitleAndEdition(id, newNome, newEdition, oldEdition) {
  const batch = writeBatch(db);

  // 1. Atualizar o documento do PSE
  const pseRef = doc(db, "pse_editions", id);
  batch.update(pseRef, {
    nome: newNome,
    edition: newEdition,
    updatedAt: serverTimestamp()
  });

  // 2. Se a edição mudou, atualizar todas as inscrições (applications) amarradas a ele
  if (newEdition !== oldEdition) {
    const q = query(collection(db, "applications"), where("edition", "==", oldEdition));
    const snap = await getDocs(q);
    
    snap.docs.forEach((appDoc) => {
      batch.update(appDoc.ref, { edition: newEdition });
    });
  }

  // Comita as mudanças atomicas
  await batch.commit();
}
