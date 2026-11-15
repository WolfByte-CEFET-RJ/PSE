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

  // Líder: vê a aba Admin em modo enxuto (Semestre leitura, barrinha PSE e card Usuários)
  // e atua na banca avaliadora (Dinâmica, Entrevista, Case)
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
    PERMISSIONS.VIEW_ADMIN, // Mostra a aba Admin no menu e abre /admin
    PERMISSIONS.VIEW_USERS, // Exibe apenas o card "Usuários" dentro de /admin
  ],

  [ROLES.MEMBRO]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
  ],

  [ROLES.AVALIADOR]: [
    PERMISSIONS.VIEW_HOME,
    PERMISSIONS.VIEW_AGENDA,
    PERMISSIONS.VIEW_PROFILE,
    PERMISSIONS.VIEW_NOTIFICATIONS,
    PERMISSIONS.VIEW_DYNAMIC,
    PERMISSIONS.VIEW_INTERVIEW,
    PERMISSIONS.EVALUATE_INTERVIEW,
    PERMISSIONS.VIEW_CASE,
    PERMISSIONS.EVALUATE_CANDIDATE,
  ],

  // Gestor: acima do Líder (gerencia dinâmicas/entrevistas/cases e vê /pse/inscritos),
  // mas ainda restrito em /admin (Semestre leitura, barrinha PSE e Usuários; demais cards ocultos)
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
    PERMISSIONS.VIEW_METRICS,
    PERMISSIONS.VIEW_APPLICANTS, // Mantém acesso à tela /pse/inscritos
    PERMISSIONS.VIEW_ADMIN,      // Mostra a aba Admin no menu e abre /admin
    PERMISSIONS.VIEW_USERS,      // Exibe o card "Usuários" (remova esta linha se quiser ocultar do Gestor também)
  ],

  [ROLES.ADMIN]: Object.values(PERMISSIONS),
};
