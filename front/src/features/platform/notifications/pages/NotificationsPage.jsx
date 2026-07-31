import { useEffect, useState } from "react";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { navigationItems } from "../../home/mocks/home.data"
import { NotificationCard } from "../../../../components/composed/NotificationCard/NotificationCard"
import { Button } from "../../../../components/ui/Button/Button"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ROLES } from "../../../../app/auth/roles"
import { getUserNotifications } from "../../../../app/services/notificationService";

// Notificações mockadas separadas por perfil
const traineeNotifications = [
  {
    id: "n1",
    title: "Inscrição Confirmada 🎉",
    description: "Sua inscrição no PSE 2026 foi recebida e confirmada com sucesso! Fique atento às próximas etapas.",
    statusBadgeText: "Confirmado",
    statusBadgeVariant: "success",
    avatarInitials: "✓",
    date: "01/06/2026 • 09:14",
    isRead: true,
    actions: null,
  },
  {
    id: "n2",
    title: "Dinâmica em Grupo Agendada 📅",
    description: "Sua participação na Dinâmica em Grupo foi confirmada para Sábado, 03/08/2026 às 14:00, na Sala 02 (Bloco A).",
    statusBadgeText: "Agendado",
    statusBadgeVariant: "info",
    avatarInitials: "📅",
    date: "18/07/2026 • 15:30",
    isRead: true,
    actions: (
      <Button variant="secondary" className="text-xs">
        Ver na Agenda
      </Button>
    ),
  },
  {
    id: "n3",
    title: "Remarcação de Dinâmica Aprovada ✅",
    description: "Seu pedido de remarcação foi aprovado! A nova data é Terça-feira, 06/08/2026 às 10:00.",
    statusBadgeText: "Aprovado",
    statusBadgeVariant: "success",
    avatarInitials: "✅",
    date: "22/07/2026 • 11:05",
    isRead: false,
    actions: (
      <Button variant="secondary" className="text-xs">
        Ver Detalhes
      </Button>
    ),
  },
  {
    id: "n4",
    title: "Resultado da Dinâmica disponível em breve ⏳",
    description: "Sua avaliação na dinâmica em grupo foi registrada. O resultado será comunicado em até 3 dias úteis.",
    statusBadgeText: "Em Avaliação",
    statusBadgeVariant: "warning",
    avatarInitials: "⏳",
    date: "06/08/2026 • 17:00",
    isRead: false,
    actions: null,
  },
];

const adminNotifications = [
  {
    id: "a1",
    title: "Pedido de Reagendamento — João Silva",
    description: "João Silva solicitou a mudança da Dinâmica de Grupo do dia 03/08 para o dia 06/08 às 10:00. Justificativa: Conflito com prova da faculdade.",
    statusBadgeText: "Pendente",
    statusBadgeVariant: "warning",
    avatarInitials: "JS",
    date: "20/07/2026 • 08:42",
    isRead: false,
    actions: (
      <>
        <Button variant="ghost" className="text-text-secondary hover:text-error text-xs">
          Recusar
        </Button>
        <Button variant="primary" className="text-xs">
          Aprovar
        </Button>
      </>
    ),
  },
  {
    id: "a2",
    title: "Pedido de Reagendamento — Maria Santos",
    description: "Maria Santos solicitou a remarcação da Entrevista do dia 22/08 para o dia 24/08 às 14:00. Justificativa: Viagem de última hora.",
    statusBadgeText: "Pendente",
    statusBadgeVariant: "warning",
    avatarInitials: "MS",
    date: "21/07/2026 • 14:18",
    isRead: false,
    actions: (
      <>
        <Button variant="ghost" className="text-text-secondary hover:text-error text-xs">
          Recusar
        </Button>
        <Button variant="primary" className="text-xs">
          Aprovar
        </Button>
      </>
    ),
  },
  {
    id: "a3",
    title: "Nova Inscrição — Pedro Henrique",
    description: "Pedro Henrique (Matrícula: 20261005MNO) realizou a inscrição no PSE 2026 para a equipe FótonWolf (Optoeletrônica).",
    statusBadgeText: "Nova",
    statusBadgeVariant: "info",
    avatarInitials: "PH",
    date: "03/06/2026 • 10:30",
    isRead: true,
    actions: (
      <Button variant="secondary" className="text-xs">
        Ver Inscrição
      </Button>
    ),
  },
];

export function NotificationsPage() {
  const { currentRole, user } = useAuth();
  const [trainingNotifications, setTrainingNotifications] = useState([]);
  const isAdmin = currentRole === ROLES.ADMIN || currentRole === ROLES.GESTOR;

  useEffect(() => {
    if (!user?.id) {
      setTrainingNotifications([]);
      return undefined;
    }

    let active = true;
    getUserNotifications(user.id)
      .then((items) => {
        if (!active) return;
        setTrainingNotifications(items.map((item) => ({
          ...item,
          date: item.createdAt?.toDate?.().toLocaleString("pt-BR") ?? "Agora",
          actions: null,
        })));
      })
      .catch((error) => console.error("Não foi possível carregar suas notificações.", error));

    return () => { active = false; };
  }, [user?.id]);

  const notifications = isAdmin
    ? [...trainingNotifications, ...adminNotifications]
    : [...trainingNotifications, ...traineeNotifications];

  // Contagem de não lidas para exibir no header
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 md:px-8">
        <DashboardHeader title="Notificações" initials="RF" />

        {/* Header com contagem de não lidas */}
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-base font-bold text-text-primary">
              {isAdmin ? "Alertas e Solicitações" : "Suas Atualizações do PSE"}
            </h2>
            {unreadCount > 0 ? (
              <p className="text-xs text-text-secondary mt-0.5">
                <span className="font-bold text-primary">{unreadCount} nova{unreadCount > 1 ? "s" : ""}</span> não lida{unreadCount > 1 ? "s" : ""}
              </p>
            ) : (
              <p className="text-xs text-text-secondary mt-0.5">Todas as notificações foram lidas.</p>
            )}
          </div>
        </div>

        {/* Lista de Notificações */}
        <div className="flex flex-col gap-4 mt-1">
          {notifications.map((notif) => (
            <div key={notif.id} className="relative">
              {/* Indicador de não lida — bolinha azul */}
              {!notif.isRead && (
                <span className="absolute -top-1.5 -left-1.5 z-10 h-3 w-3 rounded-full bg-primary border-2 border-white shadow-xs" />
              )}
              <NotificationCard
                title={notif.title}
                description={notif.description}
                statusBadgeText={notif.statusBadgeText}
                statusBadgeVariant={notif.statusBadgeVariant}
                avatarInitials={notif.avatarInitials}
                actions={notif.actions}
              />
              {/* Data da notificação */}
              <p className="text-[10px] text-text-secondary mt-1 text-right px-1">{notif.date}</p>
            </div>
          ))}
        </div>
      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
