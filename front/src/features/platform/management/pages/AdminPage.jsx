import { useNavigate } from "react-router-dom";
import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { Card } from "../../../../components/ui/Card/Card";
import { navigationItems } from "../../home/mocks/home.data";
import { AdminShortcutCard } from "../components/AdminShortcutCard";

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
      <path d="M15.2 18a3.6 3.6 0 0 1 4.3-2.8 3.6 3.6 0 0 1 2 1" strokeLinecap="round" />
    </svg>
  );
}

function TeamIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="8" cy="8.5" r="2.3" />
      <circle cx="16" cy="8.5" r="2.3" />
      <path d="M3.8 18a4.2 4.2 0 0 1 8.4 0" strokeLinecap="round" />
      <path d="M11.8 18a4.2 4.2 0 0 1 8.4 0" strokeLinecap="round" />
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
      <path d="M4 20V6.5A1.5 1.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v13" />
      <path d="M4 20h16" strokeLinecap="round" />
      <path d="M8 9h6M8 13h8" strokeLinecap="round" />
      <circle cx="16.5" cy="17" r=".7" fill="currentColor" stroke="none" />
    </svg>
  );
}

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
      <path d="M6 10.5V16l6 3 6-3v-5.5" strokeLinecap="round" />
      <path d="M12 11v8" strokeLinecap="round" />
    </svg>
  );
}

function DemandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M8 7h9M8 12h9M8 17h9" strokeLinecap="round" />
      <path d="m4.5 7 1 1 1.8-2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m4.5 12 1 1 1.8-2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m4.5 17 1 1 1.8-2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ManagementIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="3" y="6" width="18" height="15" rx="2" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

const adminSections = [
  {
    title: "Demandas",
    description: "Acesse a area de acompanhamento de demandas, prioridades e acoes operacionais.",
    actionLabel: "Abrir demandas",
    route: "/admin/demandas",
    icon: <DemandIcon />,
  },
  {
    title: "Usuarios",
    description: "Visualize usuarios, perfis e futuras acoes administrativas relacionadas a acesso.",
    actionLabel: "Abrir usuarios",
    route: "/admin/usuarios",
    icon: <UsersIcon />,
  },
  {
    title: "Equipe",
    description: "Organize membros, grupos internos e distribuicao operacional da equipe.",
    actionLabel: "Abrir equipe",
    route: "/admin/equipe",
    icon: <TeamIcon />,
  },
  {
    title: "Sala",
    description: "Gerencie salas e ambientes usados nas atividades, reunioes e treinamentos.",
    actionLabel: "Abrir salas",
    route: "/admin/salas",
    icon: <RoomIcon />,
  },
  {
    title: "Capacitacao",
    description: "Centralize treinamentos, cronogramas e recursos voltados a capacitacao interna.",
    actionLabel: "Abrir capacitacao",
    route: "/admin/capacitacao",
    icon: <TrainingIcon />,
  },
  {
    title: "Gestão",
    description: "Gerencie projetos, processos organizacionais e recursos estratégicos da empresa.",
    actionLabel: "Abrir gestão",
    route: "/admin/gestao",
    icon: <ManagementIcon />,
  },
];

export function AdminPage() {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
        <DashboardHeader title="Admin" initials="RF" />

        <Card className="rounded-[28px] border-white/70 bg-linear-to-b from-white to-slate-50/90 shadow-[0_18px_55px_rgba(15,23,42,0.08)]">
          <h2 className="font-headline text-[28px] font-bold text-text-primary">
            Painel administrativo
          </h2>

        </Card>

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {adminSections.map((section) => (
            <AdminShortcutCard
              key={section.title}
              icon={section.icon}
              title={section.title}
              description={section.description}
              actionLabel={section.actionLabel}
              onAction={() => navigate(section.route)}
            />
          ))}
        </section>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
