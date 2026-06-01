import { CalendarIcon, HomeIcon, ProfileIcon, AdminIcon, NotificationIcon } from '../../../../components/icons/icons';

export const filterItems = [
  { label: 'Todos', value: 'all' },
  { label: 'PSE', value: 'pse' },
  { label: 'Agenda', value: 'agenda' },
];

export const navigationItems = [
  { label: 'Home', value: 'home', route: '/', icon: <HomeIcon /> },
  { label: 'Agenda', value: 'agenda', route: '/agenda', icon: <CalendarIcon /> },
  { label: 'Admin', value: 'admin', route: '/admin', icon: <AdminIcon /> },
  { label: 'Notif.', value: 'notificacoes', route: '/notificacoes', icon: <NotificationIcon /> },
  { label: 'Perfil', value: 'profile', route: '/perfil', icon: <ProfileIcon /> },
];

export const candidateProgress = {
  title: 'Seu Processo Seletivo',
  actionLabel: 'Abrir etapa atual',
  steps: [
    {
      id: 'application',
      title: 'Inscricao',
      description: 'Cadastro concluido com sucesso.',
      status: 'completed',
    },
    {
      id: 'group-dynamic',
      title: 'Dinamica em grupo',
      description: 'Sua participacao foi agendada para esta semana.',
      status: 'current',
      route: '/dynamic',
    },
    {
      id: 'interview',
      title: 'Entrevista',
      description: 'Aguardando liberacao da proxima fase.',
      status: 'upcoming',
    },
    {
      id: 'case',
      title: 'Case',
      description: 'Etapa final de desenvolvimento.',
      status: 'upcoming',
    },
  ],
  nextActivity: {
    title: 'Dinamica presencial',
    date: '03 de junho',
    time: '14:00',
    location: 'Sala 02',
  },
};

export const eventCards = [
  {
    type: 'PSE',
    title: 'Proxima dinamica',
    date: 'Hoje as 14h',
    buttonText: 'Ver detalhes',
  },
  {
    type: 'Agenda',
    title: 'Entrevista individual',
    date: 'Amanha as 10h',
    buttonText: 'Abrir agenda',
  },
];
