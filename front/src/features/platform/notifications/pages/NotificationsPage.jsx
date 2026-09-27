import { useEffect, useState } from "react";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader"
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation"
import { navigationItems } from "../../../../app/config/navigation"
import { NotificationCard } from "../../../../components/composed/NotificationCard/NotificationCard"
import { Button } from "../../../../components/ui/Button/Button"
import { useAuth } from "../../../../app/auth/AuthContext"
import { ROLES } from "../../../../app/auth/roles"
import { getUserNotifications } from "../../../../app/services/notificationService";

export function NotificationsPage() {
  const { currentRole, user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const isAdmin = currentRole === ROLES.ADMIN || currentRole === ROLES.GESTOR;

  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      return undefined;
    }

    let active = true;
    getUserNotifications(user.id)
      .then((items) => {
        if (!active) return;
        setNotifications(items.map((item) => ({
          ...item,
          date: item.createdAt?.toDate?.().toLocaleString("pt-BR") ?? "Agora",
          actions: null,
        })));
      })
      .catch((_error) => {
        // console.error("Não foi possível carregar suas notificações.", _error);
      });

    return () => { active = false; };
  }, [user?.id]);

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
