import { collection, doc, getDocs, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { teamOptions } from "../../features/auth/data/teams";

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

export async function getUserNotifications(userId) {
  const snapshot = await getDocs(collection(db, "users", userId, "notifications"));
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((left, right) => (right.createdAt?.toMillis?.() ?? 0) - (left.createdAt?.toMillis?.() ?? 0));
}
