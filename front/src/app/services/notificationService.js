import { collection, doc, getDocs, query, serverTimestamp, setDoc, where, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { teamOptions } from "../../features/auth/data/teams";
import { isEligibleForEvaluator } from "./systemService";

const teamValueByLabel = new Map(teamOptions.map((team) => [team.label, team.value]));

function formatTrainingDetails(training) {
  const access = training.mode === "online" ? "online" : training.location;
  return `${training.date}, ${training.time}, ${training.mode}${access ? `, ${access}` : ""}.`;
}

export async function notifyTrainingRecipients(training) {
  const usersSnapshot = await getDocs(collection(db, "users"));
  const instructorNames = new Set(training.instructors.map((name) => name.trim().toLocaleLowerCase("pt-BR")));
  const targetTeamValues = new Set(training.audience.map((team) => teamValueByLabel.get(team) ?? team));
  const details = formatTrainingDetails(training);
  const batch = writeBatch(db);
  let recipientCount = 0;

  usersSnapshot.forEach((userDocument) => {
    const profile = userDocument.data();
    const isInstructor = instructorNames.has((profile.nome ?? "").trim().toLocaleLowerCase("pt-BR"));
    const isParticipant = (profile.equipes ?? []).some((team) => targetTeamValues.has(team));

    if (!isInstructor && !isParticipant) return;

    const notification = isInstructor
      ? {
          title: `Você foi selecionado(a) como ministrante: ${training.title}`,
          description: `Sua participação como ministrante foi agendada para ${details}${training.link ? " O link de acesso está disponível na capacitação." : ""}`,
          statusBadgeText: "Ministrante",
          statusBadgeVariant: "info",
          avatarInitials: "MC",
        }
      : {
          title: `Capacitação obrigatória: ${training.title}`,
          description: `Sua equipe foi selecionada e sua participação é necessária. Informações: ${details}${training.link ? " Consulte a capacitação para acessar a chamada." : ""}`,
          statusBadgeText: "Participação necessária",
          statusBadgeVariant: "warning",
          avatarInitials: "CT",
        };

    const notificationRef = doc(collection(db, "users", userDocument.id, "notifications"));
    batch.set(notificationRef, { ...notification, isRead: false, createdAt: serverTimestamp() });
    recipientCount += 1;
  });

  if (recipientCount > 0) await batch.commit();
  return recipientCount;
}

export async function notifyEventRecipients(event) {
  const usersSnapshot = await getDocs(collection(db, "users"));
  const deadline = new Date(`${event.deadline}T23:59`).toLocaleDateString("pt-BR");
  const batch = writeBatch(db);

  usersSnapshot.forEach((userDocument) => {
    const notificationRef = doc(collection(db, "users", userDocument.id, "notifications"));
    batch.set(notificationRef, {
      title: `Novo evento: ${event.title}`,
      description: `${event.description || "Há um novo formulário disponível."} Preencha suas respostas até ${deadline}.`,
      statusBadgeText: "Novo evento",
      statusBadgeVariant: "info",
      avatarInitials: "EV",
      isRead: false,
      createdAt: serverTimestamp(),
    });
  });

  if (!usersSnapshot.empty) await batch.commit();
  return usersSnapshot.size;
}

export async function notifyUser(userId, notification) {
  if (!userId) return;
  const notificationRef = doc(collection(db, "users", userId, "notifications"));
  await setDoc(notificationRef, {
    ...notification,
    isRead: false,
    createdAt: serverTimestamp(),
  });
}

// DIDÁTICO: Dispara notificação em lote para todos os avaliadores aptos quando o Admin
// vira a etapa do PSE para Entrevista, convidando-os a declarar disponibilidade/intenções.
export async function notifyEligibleEvaluatorsInterviewOpen(edition, activeSemester) {
  const usersQuery = query(
    collection(db, "users"),
    where("cargo", "in", ["gestor", "avaliador", "admin", "lider", "membro"])
  );
  const usersSnapshot = await getDocs(usersQuery);

  const eligibleDocs = usersSnapshot.docs.filter((userDocument) => {
    const profile = userDocument.data();
    if (profile.status === "inativo") return false;
    return isEligibleForEvaluator(profile.semestreIngresso, activeSemester, profile.cargo);
  });

  const BATCH_LIMIT = 400;
  let notifiedCount = 0;

  for (let i = 0; i < eligibleDocs.length; i += BATCH_LIMIT) {
    const chunk = eligibleDocs.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((userDocument) => {
      const notificationRef = doc(collection(db, "users", userDocument.id, "notifications"));
      batch.set(notificationRef, {
        title: `Entrevistas abertas — Declare sua disponibilidade (PSE ${edition || ""})`.trim(),
        description:
          "A etapa de Entrevista Individual começou! Acesse o painel de Entrevistas para marcar os dias e horários em que você pode avaliar trainees da sua equipe.",
        statusBadgeText: "Coleta aberta",
        statusBadgeVariant: "info",
        avatarInitials: "EN",
        targetRoute: "/admin/entrevistas",
        actionLabel: "🗓️ Declarar disponibilidade ➔",
        isRead: false,
        createdAt: serverTimestamp(),
      });
      notifiedCount += 1;
    });
    await batch.commit();
  }

  return notifiedCount;
}

// DIDÁTICO: Dispara notificação em lote para todos os membros ativos quando o Admin
// oficializa ou vira o Semestre Global, convidando-os a revisar/atualizar a PCH.
export async function notifyActiveMembersSemesterRollover(newSemester) {
  const usersQuery = query(
    collection(db, "users"),
    where("cargo", "in", ["gestor", "avaliador", "admin", "lider", "membro"])
  );
  const usersSnapshot = await getDocs(usersQuery);

  const activeMembers = usersSnapshot.docs.filter((userDocument) => {
    const profile = userDocument.data();
    return profile.status !== "inativo";
  });

  // O Firestore aceita até 500 operações por writeBatch; usamos 400 como margem segura.
  const BATCH_LIMIT = 400;
  let notifiedCount = 0;

  for (let i = 0; i < activeMembers.length; i += BATCH_LIMIT) {
    const chunk = activeMembers.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);
    chunk.forEach((userDocument) => {
      const notificationRef = doc(collection(db, "users", userDocument.id, "notifications"));
      batch.set(notificationRef, {
        title: `Novo semestre (${newSemester}) — Atualize sua PCH`,
        description: `O Semestre Global virou para ${newSemester}! Revise e salve seus horários livres da semana (você pode copiar do semestre anterior e editar sempre que quiser no Perfil).`,
        statusBadgeText: "Novo semestre",
        statusBadgeVariant: "info",
        avatarInitials: "PC",
        targetRoute: "/perfil",
        actionLabel: "🗓️ Atualizar Meu PCH ➔",
        isRead: false,
        createdAt: serverTimestamp(),
      });
      notifiedCount += 1;
    });
    await batch.commit();
  }

  return notifiedCount;
}

// Busca solicitações de remarcação e dia específico pendentes diretamente de reschedule_requests
// para exibir na central de notificações da gestão (sem abrir escrita de trainees em /users/{gestor}/notifications).
export async function getPendingRescheduleNotifications(edition) {
  const constraints = [where("status", "==", "pendente")];
  if (edition) constraints.push(where("edition", "==", String(edition)));
  const snapshot = await getDocs(query(collection(db, "reschedule_requests"), ...constraints));

  return snapshot.docs
    .map((item) => {
      const data = item.data();
      const isInterview = data.stageType === "interview";
      const isSpecificDay =
        isInterview && (data.tipo === "dia_especifico" || data.tipo === "sem_disponibilidade");

      if (isSpecificDay) {
        const modeInfo = data.preferredMode ? ` (${data.preferredMode})` : "";
        const dateInfo = data.requestedSlot
          ? `Data desejada: ${data.requestedSlot}${modeInfo}.`
          : "Sem horário compatível na grade atual.";
        return {
          id: `reschedule_${item.id}`,
          title:
            data.tipo === "dia_especifico"
              ? "Solicitação de dia específico (Entrevista)"
              : "Trainee sem horário compatível (Entrevista)",
          description: `${data.candidateName || "Um candidato"}: ${dateInfo}${data.justificativa ? ` Motivo: "${data.justificativa}"` : ""}`,
          statusBadgeText: "Pendente",
          statusBadgeVariant: "warning",
          avatarInitials: "EN",
          isRead: false,
          createdAt: data.criadoEm ?? null,
          targetRoute: "/admin/entrevistas",
          targetState: { tab: "remarcacoes" },
        };
      }

      const isFullDynamic = !isInterview && Boolean(data.targetWasFull);
      return {
        id: `reschedule_${item.id}`,
        title: isFullDynamic
          ? "Pedido de remarcação em dia lotado (Dinâmica)"
          : `Pedido de remarcação (${isInterview ? "Entrevista" : "Dinâmica"})`,
        description: isFullDynamic
          ? `${data.candidateName || "Um candidato"} solicitou mudar de ${data.currentSlot || "horário atual"} para ${data.requestedSlot || "novo horário"} (sessão lotada — avalie aumentar +1 vaga).${data.justificativa ? ` Justificativa: "${data.justificativa}"` : ""}`
          : `${data.candidateName || "Um candidato"} solicitou mudar de ${data.currentSlot || "horário atual"} para ${data.requestedSlot || "novo horário"}.${data.justificativa ? ` Justificativa: "${data.justificativa}"` : ""}`,
        statusBadgeText: isFullDynamic ? "Dia lotado • +1 vaga?" : "Pendente",
        statusBadgeVariant: "warning",
        avatarInitials: isInterview ? "EN" : "DG",
        isRead: false,
        createdAt: data.criadoEm ?? null,
        targetRoute: isInterview ? "/admin/entrevistas" : "/admin/dinamicas",
        targetState: { tab: "remarcacoes" },
      };
    })
    .sort((left, right) => (right.createdAt?.toMillis?.() ?? 0) - (left.createdAt?.toMillis?.() ?? 0));
}

export async function getUserNotifications(userId) {
  const snapshot = await getDocs(collection(db, "users", userId, "notifications"));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((left, right) => (right.createdAt?.toMillis?.() ?? 0) - (left.createdAt?.toMillis?.() ?? 0));
}
