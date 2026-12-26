// ============================================================================
// DICIONÁRIO DE PERMISSÕES (PERMISSIONS)
// ============================================================================
export const PERMISSIONS = {
  VIEW_HOME: 'view_home',
  VIEW_AGENDA: 'view_agenda',
  VIEW_PROFILE: 'view_profile',
  VIEW_NOTIFICATIONS: 'view_notif',

  VIEW_DYNAMIC: 'view_dynamic',
  MANAGE_DYNAMIC: 'manage_dynamic',

  VIEW_INTERVIEW: 'view_interview',
  MANAGE_INTERVIEW: 'manage_interview',
  EVALUATE_INTERVIEW: 'eval_interview',

  VIEW_CASE: 'view_case',
  MANAGE_CASE: 'manage_case',

  EVALUATE_CANDIDATE: 'eval_candidate',
  APPROVE_PSE_STAGE: 'approve_pse_stage', // Aprovar/Reprovar na Dinâmica e Entrevista (Gestor, Líder, Admin)
  EVALUATE_CASE: 'eval_case',             // Acessar e avaliar/aprovar o Case (Gestor, Líder da equipe, Admin)
  VIEW_METRICS: 'view_metrics',

  // Permissões granulares do Painel Admin (controlam visibilidade de abas, cards e rotas)
  VIEW_ADMIN: 'view_admin',             // Exibe a aba "Admin" no menu e libera /admin
  VIEW_PSE_HISTORY: 'view_pse_history', // Card e rota /admin/historico
  VIEW_TRAINING: 'view_training',       // Card e rota /admin/capacitacao
  VIEW_EVENTS: 'view_events',           // Card e rota /admin/eventos
  VIEW_USERS: 'view_users',             // Card e rota /admin/usuarios
  VIEW_APPLICANTS: 'view_applicants',   // Rota /pse/inscritos (Triagem de Inscritos)
  MANAGE_USERS: 'manage_users',
};
