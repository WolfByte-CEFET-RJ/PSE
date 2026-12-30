import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { navigationItems } from "../../../../app/config/navigation";
import { useAuth } from "../../../../app/auth/AuthContext";
import { ROLES } from "../../../../app/auth/roles";
import { PERMISSIONS } from "../../../../app/auth/permissions";
import { AdminShortcutCard } from "../components/AdminShortcutCard";
import { PseScheduleCard } from "../components/PseScheduleCard";
import { SemesterControlCard } from "../components/SemesterControlCard";
import { Card } from "../../../../components/ui/Card/Card";
import { Badge } from "../../../../components/ui/Badge/Badge";
import { Button } from "../../../../components/ui/Button/Button";
import {
  GLOBAL_SCOPE,
  formatEquipeDisplayName,
} from "../../../../app/services/cargosService";

function TrainingIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4.5 7.5 12 4l7.5 3.5L12 11 4.5 7.5Z" />
      <path d="M6 10.5V16l6 3 6-3v-5.5M12 11v8" strokeLinecap="round" />
    </svg>
  );
}

function EventIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6" strokeLinecap="round" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="9" cy="8" r="2.5" />
      <path d="M4.5 18a4.5 4.5 0 0 1 9 0" strokeLinecap="round" />
      <circle cx="17.5" cy="9" r="2" />
      <path
        d="M15.2 18a3.6 3.6 0 0 1 4.3-2.8 3.6 3.6 0 0 1 2 1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function RoomIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M4 20h16M6 20V5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v15" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M10 9h4M10 13h4M11 20v-3h2v3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Cada card de atalho recebe sua permissão específica.
// Quem não tiver a permissão correspondente não verá o card na tela.
const adminSections = [
  {
    title: "Histórico de PSEs",
    description:
      "Acesse o arquivo de processos seletivos anteriores, relatórios de conversão e trainees aprovados.",
    actionLabel: "Abrir histórico",
    route: "/admin/historico",
    permission: PERMISSIONS.VIEW_PSE_HISTORY,
    icon: <HistoryIcon />,
  },
  {
    title: "Capacitação",
    description:
      "Planeje turmas, ministrantes, equipes participantes e a logística de cada capacitação.",
    actionLabel: "Abrir capacitação",
    route: "/admin/capacitacao",
    permission: PERMISSIONS.VIEW_TRAINING,
    icon: <TrainingIcon />,
  },
  {
    title: "Eventos",
    description:
      "Crie eventos e formulários compartilháveis, adaptados a cada necessidade.",
    actionLabel: "Abrir eventos",
    route: "/admin/eventos",
    permission: PERMISSIONS.VIEW_EVENTS,
    icon: <EventIcon />,
  },
  {
    title: "Usuários",
    description:
      "Visualize usuários, perfis e futuras ações administrativas relacionadas a acesso.",
    actionLabel: "Abrir usuários",
    route: "/admin/usuarios",
    permission: PERMISSIONS.VIEW_USERS,
    icon: <UsersIcon />,
  },
  {
    title: "Salas do Ramo",
    description:
      "Cadastre e gerencie as salas físicas para dinâmicas em grupo (1 por horário) e entrevistas presenciais (até 3 por horário).",
    actionLabel: "Abrir salas",
    route: "/admin/salas",
    permission: PERMISSIONS.MANAGE_INTERVIEW,
    icon: <RoomIcon />,
  },
];

export function AdminPage() {
  const navigate = useNavigate();
  const { currentRole, hasPermission, activeTeamScope, canSwitchTeamScope } = useAuth();
  const isAdmin = currentRole === ROLES.ADMIN;
  const activeScopeLabel =
    activeTeamScope === GLOBAL_SCOPE
      ? "🌐 Visão Global (Todas)"
      : formatEquipeDisplayName(activeTeamScope);

  // Filtra os cards mantendo apenas os que o usuário logado tem permissão para acessar;
  // os demais ficam completamente ocultos na tela.
  const visibleSections = adminSections.filter(
    (section) => !section.permission || hasPermission(section.permission)
  );

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
        <DashboardHeader title="Admin" initials="RF" />

        {/* Cabeçalho exclusivo do Administrador Geral */}
        {isAdmin && (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between shadow-xs mb-1">
            <div className="flex items-center gap-2">
              <span className="text-xl">⚙️</span>
              <div>
                <h2 className="text-sm font-bold text-text-primary">Admin do Processo Seletivo</h2>
              </div>
            </div>
          </div>
        )}

        {/* Resumo compacto da visão ativa + atalho para trocar na tela de seleção de sessão */}
        <Card className="py-3 px-4 border-primary/20 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                Visão ativa:
              </span>
              <Badge variant="primary">{activeScopeLabel}</Badge>
            </div>
            {canSwitchTeamScope && (
              <Button
                type="button"
                variant="secondary"
                className="!min-h-[36px] !py-1.5 !px-3 text-xs"
                onClick={() => navigate("/selecionar-visao")}
              >
                🔄 Trocar visão / equipe
              </Button>
            )}
          </div>
        </Card>

        {/* Semestre Global: Admin edita; Gestor e Líder apenas visualizam */}
        <SemesterControlCard />

        {/* PSE: Admin gerencia; Gestor e Líder veem apenas a barrinha de status */}
        <PseScheduleCard />

        {visibleSections.length > 0 && (
          <section className="grid gap-4 md:grid-cols-2">
            {visibleSections.map((section) => (
              <AdminShortcutCard
                key={section.title}
                {...section}
                onAction={() => navigate(section.route)}
              />
            ))}
          </section>
        )}
      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
