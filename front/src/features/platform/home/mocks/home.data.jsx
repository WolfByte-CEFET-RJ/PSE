import {
  CalendarIcon,
  HomeIcon,
  ProfileIcon,
  AdminIcon,
  NotificationIcon,
} from "../../../../components/icons/icons";
import { PERMISSIONS } from "../../../../app/auth/permissions";

export const filterItems = [
  { label: "Todos", value: "all" },
  { label: "PSE", value: "pse" },
  { label: "Agenda", value: "agenda" },
];

export const navigationItems = [
  { label: "Home", value: "home", route: "/", icon: <HomeIcon /> },
  {
    label: "Agenda",
    value: "agenda",
    route: "/agenda",
    icon: <CalendarIcon />,
  },
  { label: "Admin", value: "admin", route: "/admin", permission: PERMISSIONS.VIEW_ADMIN, icon: <AdminIcon /> },
  {
    label: "Notif.",
    value: "notificações",
    route: "/notificacoes",
    icon: <NotificationIcon />,
  },
  {
    label: "Perfil",
    value: "profile",
    route: "/perfil",
    icon: <ProfileIcon />,
  },
];
