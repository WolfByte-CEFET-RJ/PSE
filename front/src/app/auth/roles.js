import { PERMISSIONS } from './permissions';

export const ROLES = {
  TRAINEE: 'trainee',
  MEMBRO: 'membro',
  AVALIADOR: 'avaliador',
  LIDER: 'lider',
  GESTOR: 'gestor',
  ADMIN: 'admin',
};

export const ROLE_LABELS = {
  [ROLES.TRAINEE]: 'Trainee / Candidato',
  [ROLES.MEMBRO]: 'Membro Efetivo',
  [ROLES.AVALIADOR]: 'Avaliador',
  [ROLES.LIDER]: 'Líder de Equipe / Área',
  [ROLES.GESTOR]: 'Gestor Operacional',
  [ROLES.ADMIN]: 'Administrador Geral',
};

export const ROLE_PERMISSIONS = {
  [ROLES.TRAINEE]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
  ],

  // Líder: vê a aba Admin em modo enxuto (Semestre leitura, barrinha PSE e card Usuários),
  // avalia e aprova na Dinâmica/Entrevista e avalia o Case da própria equipe
  [ROLES.LIDER]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.EVALUATE_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
    PERMISSIONS.EVALUATE_CANDIDATE,
    PERMISSIONS.APPROVE_PSE_STAGE,
    PERMISSIONS.EVALUATE_CASE,
    PERMISSIONS.VIEW_ADMIN, // Mostra a aba Admin no menu e abre /admin
    PERMISSIONS.VIEW_USERS, // Exibe apenas o card "Usuários" (restrito à sua equipe)
  ],

  // Membro comum: em carência vê apenas Home/Agenda/Perfil/Notificações.
  // Quando cumpre 1 semestre efetivo (+6m), o AuthContext libera dinamicamente as permissões de banca (Dinâmica e Entrevista).
  [ROLES.MEMBRO]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
  ],

  // Avaliador (legado) / Membro pós-carência: avalia Dinâmica e Entrevista sem restringir equipe (não aprova etapa nem acessa Case)
  [ROLES.AVALIADOR]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.EVALUATE_INTERVIEW,
    PERMISSIONS.EVALUATE_CANDIDATE,
  ],

  // Gestor: gerencia dinâmicas/entrevistas (visão aberta), aprova etapas e vê Inscritos/Case/Usuários da própria equipe
  [ROLES.GESTOR]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.MANAGE_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.MANAGE_INTERVIEW,
    PERMISSIONS.EVALUATE_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
    PERMISSIONS.MANAGE_CASE,
    PERMISSIONS.EVALUATE_CANDIDATE,
    PERMISSIONS.APPROVE_PSE_STAGE,
    PERMISSIONS.EVALUATE_CASE,
    PERMISSIONS.VIEW_METRICS,
    PERMISSIONS.VIEW_APPLICANTS, // Mantém acesso à tela /pse/inscritos (restrito à sua equipe)
    PERMISSIONS.VIEW_ADMIN,      // Mostra a aba Admin no menu e abre /admin
    PERMISSIONS.VIEW_USERS,      // Exibe o card "Usuários" (restrito à sua equipe)
  ],

  [ROLES.ADMIN]: Object.values(PERMISSIONS),
};
