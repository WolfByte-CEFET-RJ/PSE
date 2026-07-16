import { DashboardHeader } from "../../../../components/composed/DashboardHeader/DashboardHeader";
import { Card } from "../../../../components/ui/Card/Card";
import { BottomNavigation } from "../../../../components/ui/BottomNavigation/BottomNavigation";
import { navigationItems } from "../../home/mocks/home.data";

export function ManagementWorkspacePage({
  title,
  description,
  helperTitle = "Proximos passos",
  helperText = "Esta tela pode receber cards, listagens e acoes administrativas conforme a funcionalidade evoluir.",
}) {
  return (
    <main className="min-h-screen bg-background pb-28">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8">
        <DashboardHeader title={title} initials="RF" />

        <Card className="rounded-[28px] border-white/70 bg-linear-to-b from-white to-slate-50/90 shadow-[0_18px_55px_rgba(15,23,42,0.08)]">
          <h2 className="font-headline text-[28px] font-bold text-text-primary">
            {title}
          </h2>
          <p className="mt-3 max-w-3xl text-base leading-7 text-text-secondary">
            {description}
          </p>
        </Card>

        <Card className="rounded-[24px] bg-surface-muted/70">
          <h3 className="font-headline text-[22px] font-bold text-text-primary">
            {helperTitle}
          </h3>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            {helperText}
          </p>
        </Card>
      </div>

      <BottomNavigation items={navigationItems} />
    </main>
  );
}
