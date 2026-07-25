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

export const candidateProgress = {
  title: "Seu Processo Seletivo",
  actionLabel: "Abrir etapa atual",
  steps: [
    {
      id: "application",
      title: "Inscrição",
      description: "Cadastro concluído com sucesso.",
      status: "completed",
      route: "/pse/inscricao",
      result: "aprovado",
    },
    {
      id: "group-dynamic",
      title: "Dinâmica em grupo",
      description: "Sua participação foi agendada para esta semana.",
      status: "current",
      route: "/dynamic",
      result: "em_avaliacao",
    },
    {
      id: "interview",
      title: "Entrevista",
      description: "Aguardando liberação da próxima fase.",
      status: "upcoming",
      route: "/interview",
      result: null,
    },
    {
      id: "case",
      title: "Case",
      description: "Etapa final de desenvolvimento.",
      status: "upcoming",
      result: null,
    },
  ],
  nextActivity: {
    title: "Dinâmica presencial",
    date: "03 de junho",
    time: "14:00",
    location: "Sala 02",
  },
};

export const eventCards = [
  {
    type: "PSE",
    title: "Próxima dinâmica",
    date: "Hoje às 14h",
    buttonText: "Ver detalhes",
  },
  {
    type: "Agenda",
    title: "Entrevista individual",
    date: "Amanhã às 10h",
    buttonText: "Abrir agenda",
  },
];
