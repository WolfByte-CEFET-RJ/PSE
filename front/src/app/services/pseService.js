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

// Normaliza o nome do PSE para comparação sem falhas por espaços extras ou maiúsculas/minúsculas
function normalizePseName(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

// Normaliza a edição para comparação (ex: "26.2" -> "2026.2")
function normalizePseEditionValue(edition) {
  const formatted = formatPseEdition(edition);
  return formatted === "---" ? "" : formatted;
}

// Verifica na coleção pse_editions (ativas ou encerradas) se já existe conflito de edição ou nome
export async function checkPseAvailability(nome, edition, excludeId = null) {
  const targetEdition = normalizePseEditionValue(edition);
  const targetName = normalizePseName(nome);

  if (!targetEdition) {
    return {
      available: false,
      reason: "Semestre da edição inválido para iniciar o PSE.",
    };
  }

  const snap = await getDocs(collection(db, "pse_editions"));
  for (const docSnap of snap.docs) {
    if (excludeId && docSnap.id === excludeId) continue;
    const data = docSnap.data();
    const existingEdition = normalizePseEditionValue(data.edition ?? data.edicao);
    const existingName = normalizePseName(data.nome);

    if (existingEdition && existingEdition === targetEdition) {
      return {
        available: false,
        reason: `Já existe um PSE para o semestre ${targetEdition}. Vire o Semestre Global no painel acima antes de iniciar uma nova edição.`,
      };
    }

    if (targetName && existingName && existingName === targetName) {
      return {
        available: false,
        reason: `Já existe uma edição do PSE cadastrada com o nome "${String(nome).trim()}".`,
      };
    }
  }

  return { available: true, reason: "" };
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

// Inicia um novo processo seletivo garantindo que não exista outra edição duplicada e nenhum PSE antigo fique "active"
export async function startPse(nome, edition) {
  const canonicalEdition = normalizePseEditionValue(edition);
  const canonicalName = String(nome || `PSE IEEE CEFET ${canonicalEdition}`)
    .trim()
    .replace(/\s+/g, " ");

  const availability = await checkPseAvailability(canonicalName, canonicalEdition);
  if (!availability.available) {
    throw new Error(availability.reason);
  }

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
    nome: canonicalName,
    edition: canonicalEdition,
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

// Gera variações normalizadas de uma edição (ex: "2026.2", "26.2", número) para compatibilidade com registros antigos
export function buildEditionFilters(edition) {
  const raw = String(edition ?? "").trim();
  const formatted = formatPseEdition(raw);
  const short = /^20(\d{2}\.\d+)$/.test(formatted) ? formatted.replace(/^20/, "") : null;
  const num = Number(raw);
  const values = [edition, raw];
  if (formatted && formatted !== "---") values.push(formatted);
  if (short) values.push(short);
  if (Number.isFinite(num) && raw !== "") values.push(num);
  return Array.from(
    new Set(values.filter((v) => v !== null && v !== undefined && v !== "" && v !== "---"))
  );
}

// Encerra oficialmente o PSE atual, salvando o resumo consolidado (métricas, equipes e funil) no documento da edição
export async function closePse(id, summary = null) {
  const ref = doc(db, "pse_editions", id);
  const payload = {
    status: "closed",
    closedAt: serverTimestamp(),
  };

  if (summary && typeof summary === "object") {
    payload.totalInscritos = Number(summary.totalInscritos ?? 0);
    payload.totalAprovados = Number(summary.totalAprovados ?? 0);
    payload.totalReprovados = Number(summary.totalReprovados ?? 0);
    payload.totalDesistentes = Number(summary.totalDesistentes ?? 0);
    payload.equipesParticipantes = Array.isArray(summary.equipesParticipantes)
      ? summary.equipesParticipantes
      : [];
    payload.funnel = Array.isArray(summary.funnel) ? summary.funnel : [];
  }

  await updateDoc(ref, payload);
}

// Atualiza o nome e edição do PSE garantindo unicidade e atualizando as inscrições vinculadas
export async function updatePseTitleAndEdition(id, newNome, newEdition, oldEdition) {
  const canonicalEdition = normalizePseEditionValue(newEdition);
  const canonicalName = String(newNome || "").trim().replace(/\s+/g, " ");

  const availability = await checkPseAvailability(canonicalName, canonicalEdition, id);
  if (!availability.available) {
    throw new Error(availability.reason);
  }

  const batch = writeBatch(db);

  // 1. Atualizar o documento do PSE
  const pseRef = doc(db, "pse_editions", id);
  batch.update(pseRef, {
    nome: canonicalName,
    edition: canonicalEdition,
    updatedAt: serverTimestamp()
  });

  // 2. Se a edição mudou, atualizar todas as inscrições (applications) amarradas a ele
  if (canonicalEdition !== oldEdition) {
    const q = query(collection(db, "applications"), where("edition", "==", oldEdition));
    const snap = await getDocs(q);
    
    snap.docs.forEach((appDoc) => {
      batch.update(appDoc.ref, { edition: canonicalEdition });
    });
  }

  // Comita as mudanças atomicas
  await batch.commit();
}
