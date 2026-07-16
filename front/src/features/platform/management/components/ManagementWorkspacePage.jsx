import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { Card } from "../../../../components/ui/Card/Card";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { navigationItems } from "../../home/mocks/home.data";
import { useNavigate } from "react-router-dom";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";

export function ManagementWorkspacePage({
  title,
  description,
  helperTitle = "Proximos passos",
  helperText = "Esta tela pode receber cards, listagens e acoes administrativas conforme a funcionalidade evoluir.",
}) {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
        <div className="flex items-center gap-2 text-primary -mb-2">
          <IconButton onClick={() => navigate(-1)} variant="ghost" className="h-10 w-10" aria-label="Voltar">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </IconButton>
          <span className="font-medium cursor-pointer" onClick={() => navigate(-1)}>
            Voltar
          </span>
        </div>

        <DashboardHeader title={title} initials="RF" />
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
