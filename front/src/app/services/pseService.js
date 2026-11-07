import { collection, query, where, getDocs, updateDoc, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase";

// DIDÁTICO: Formata o identificador da edição no padrão oficial de 4 dígitos (ex: "2026.1").
// Se receber uma edição legada de 2 dígitos ("26.1"), completa para "2026.1".
// Se já estiver com 4 dígitos ("2026.1"), mantém intacto sem duplicar o prefixo ("202026.1").
export function formatPseEdition(edition) {
  if (!edition) return "---";
  const raw = String(edition).trim();
  return /^\d{2}\.\d+$/.test(raw) ? `20${raw}` : raw;
}

// Busca o processo seletivo atualmente ativo (se houver)
export async function getActivePse() {
  const q = query(collection(db, "pse_editions"), where("status", "==", "active"));
  const snap = await getDocs(q);
  if (snap.empty) return null;

  // DIDÁTICO: Caso existam documentos "active" antigos de testes anteriores no banco,
  // ordenamos em memória pela data de início (mais recente primeiro) sem exigir índice composto no Firestore.
  const sortedDocs = [...snap.docs].sort((a, b) => {
    const timeA = a.data().startedAt?.toMillis?.() ?? 0;
    const timeB = b.data().startedAt?.toMillis?.() ?? 0;
    return timeB - timeA;
  });

  const docRef = sortedDocs[0];
  return { id: docRef.id, ...docRef.data() };
}

// Inicia um novo processo seletivo garantindo que nenhum PSE antigo continue "active"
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

  // DIDÁTICO [TRANSAÇÃO EM LOTE ATÔMICO]:
  // 1. Buscamos qualquer edição anterior que tenha ficado "active" por acidente/teste;
  // 2. Fechamos todas elas (status: "closed") e criamos a nova edição no MESMO writeBatch.
  // Assim, nunca existirão dois PSEs ativos concorrendo no banco!
  const batch = writeBatch(db);

  const activeQuery = query(collection(db, "pse_editions"), where("status", "==", "active"));
  const activeSnap = await getDocs(activeQuery);
  activeSnap.forEach((staleDoc) => {
    batch.update(staleDoc.ref, {
      status: "closed",
      closedAt: serverTimestamp(),
    });
  });

  // Gera um ID novo na coleção pse_editions e agenda a gravação no mesmo lote
  const newPseRef = doc(collection(db, "pse_editions"));
  batch.set(newPseRef, payload);

  await batch.commit();
  return { id: newPseRef.id, ...payload };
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
