import {
  CalendarIcon,
  HomeIcon,
  ProfileIcon,
  AdminIcon,
  NotificationIcon,
} from "../../components/icons/icons";
import { PERMISSIONS } from "../auth/permissions";

export const filterItems = [
  { label: "Todos", value: "all" },
  { label: "PSE", value: "pse" },
  { label: "Agenda", value: "agenda" },
];

export const navigationItems = [
  { label: "Home", value: "home", route: "/home", icon: <HomeIcon /> },
  {
    label: "Agenda",
    value: "agenda",
    route: "/agenda",
    permission: PERMISSIONS.VIEW_AGENDA, // oculta a aba se não tiver permissão
    icon: <CalendarIcon />,
  },
  { label: "Admin", value: "admin", route: "/admin", permission: PERMISSIONS.VIEW_ADMIN, icon: <AdminIcon /> },
  {
    label: "Notif.",
    value: "notificações",
    route: "/notificacoes",
    permission: PERMISSIONS.VIEW_NOTIFICATIONS, // oculta a aba se não tiver permissão
    icon: <NotificationIcon />,
  },
  {
    label: "Perfil",
    value: "profile",
    route: "/perfil",
    icon: <ProfileIcon />,
  },
];
