import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { navigationItems } from "../../../../app/config/navigation"
import { NotificationCard } from "../../../../components/composed/NotificationCard/NotificationCard"
import { Button } from "../../../../components/ui/Button/Button"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ROLES } from "../../../../app/auth/roles"
import {
  getPendingRescheduleNotifications,
  getUserNotifications,
} from "../../../../app/services/notificationService";

export function NotificationsPage() {
  const navigate = useNavigate();
  const { currentRole, user, activePse } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const isAdmin = currentRole === ROLES.ADMIN || currentRole === ROLES.GESTOR;

  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      return undefined;
    }

    let active = true;
    const loadNotifications = async () => {
      try {
        const [personalItems, rescheduleItems] = await Promise.all([
          getUserNotifications(user.id),
          isAdmin
            ? getPendingRescheduleNotifications(activePse?.edition).catch(() => [])
            : Promise.resolve([]),
        ]);
        if (!active) return;

        const merged = [...rescheduleItems, ...personalItems].sort(
          (left, right) => (right.createdAt?.toMillis?.() ?? 0) - (left.createdAt?.toMillis?.() ?? 0)
        );

        setNotifications(
          merged.map((item) => ({
            ...item,
            date: item.createdAt?.toDate?.().toLocaleString("pt-BR") ?? "Agora",
            actions: item.targetRoute ? (
              <Button
                type="button"
                variant="secondary"
                className="text-xs !min-h-[36px] !py-1.5 !px-3"
                onClick={() => navigate(item.targetRoute, { state: item.targetState })}
              >
                {/* DIDÁTICO: Usa o texto específico da notificação (ex.: PCH ou Entrevista) ou cai no padrão de remarcação */}
                {item.actionLabel || "Analisar remarcação ➔"}
              </Button>
            ) : null,
          }))
        );
      } catch (_error) {
        // Falha transitória ao carregar notificações
      }
    };

    loadNotifications();
    return () => { active = false; };
  }, [user?.id, isAdmin, activePse?.edition, navigate]);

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
