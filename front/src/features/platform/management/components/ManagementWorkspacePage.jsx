import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { Card } from "../../../../components/ui/Card/Card";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { navigationItems } from "../../../../app/config/navigation";
import { useNavigate } from "react-router-dom";
import { IconButton } from "../../../../components/ui/IconButton/IconButton";

export function ManagementWorkspacePage({
  title,
  description,
  helperTitle = "Proximos passos",
  helperText = "Esta tela pode receber cards, listagens e acoes administrativas conforme a funcionalidade evoluir.",
  children,
}) {
  const navigate = useNavigate();

  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
        {/* Cabeçalho com botão de Voltar inline circular */}
        <div className="flex items-center gap-3">
          <IconButton
            aria-label="Voltar para o Admin"
            variant="secondary"
            onClick={() => navigate(-1)}
            className="h-10 w-10 shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </IconButton>
          <div className="min-w-0 flex-1">
            <DashboardHeader title={title} initials="RF" />
          </div>
        </div>
        {children ? children : (
          <Card className="grid gap-2 border-primary/15 bg-primary-light/20">
            <h2 className="font-headline text-xl font-bold text-text-primary">{helperTitle}</h2>
            <p className="text-sm leading-6 text-text-secondary">{description}</p>
            <p className="text-sm leading-6 text-text-secondary">{helperText}</p>
          </Card>
        )}
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
