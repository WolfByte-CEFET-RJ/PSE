import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { navigationItems } from "../../../../app/config/navigation";
import { useAuth } from "../../../../app/auth/AuthContext";
import { ROLES } from "../../../../app/auth/roles";
import { AdminShortcutCard } from "../components/AdminShortcutCard";
import { PseScheduleCard } from "../components/PseScheduleCard";
import { SemesterControlCard } from "../components/SemesterControlCard";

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

const adminSections = [
  {
    title: "Histórico de PSEs",
    description:
      "Acesse o arquivo de processos seletivos anteriores, relatórios de conversão e trainees aprovados.",
    actionLabel: "Abrir histórico",
    route: "/admin/historico",
    icon: <HistoryIcon />,
  },
  {
    title: "Capacitação",
    description:
      "Planeje turmas, ministrantes, equipes participantes e a logística de cada capacitação.",
    actionLabel: "Abrir capacitação",
    route: "/admin/capacitacao",
    icon: <TrainingIcon />,
  },
  {
    title: "Eventos",
    description:
      "Crie eventos e formulários compartilháveis, adaptados a cada necessidade.",
    actionLabel: "Abrir eventos",
    route: "/admin/eventos",
    icon: <EventIcon />,
  },
  {
    title: "Usuários",
    description:
      "Visualize usuários, perfis e futuras ações administrativas relacionadas a acesso.",
    actionLabel: "Abrir usuários",
    route: "/admin/usuarios",
    icon: <UsersIcon />,
  },
];

export function AdminPage() {
  const navigate = useNavigate();
  const { currentRole } = useAuth();
  const isAdmin = currentRole === ROLES.ADMIN;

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

        {/* Semestre Global: com botões de edição para Admin e visualização limpa para Gestor */}
        <SemesterControlCard />

        {/* PSE: painel completo para Admin e marcador enxuto de etapa para Gestor */}
        <PseScheduleCard />
        <section className="grid gap-4 md:grid-cols-2">
          {adminSections.map((section) => (
            <AdminShortcutCard
              key={section.title}
              {...section}
              onAction={() => navigate(section.route)}
            />
          ))}
        </section>
      </div>
      <BottomNavigation items={navigationItems} />
    </main>
  );
}
