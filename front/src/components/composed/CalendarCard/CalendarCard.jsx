import { Card } from "../../ui/Card/Card";

export function CalendarCard({
  title = "Calendário",
  subtitle,
  children,
  className = "",
}) {
  return (
    <Card className={className}>
      <div className="mb-6">
        <h3 className="font-headline text-[20px] font-bold">{title}</h3>
        {subtitle ? (
          <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
        ) : null}
      </div>

      <div>{children}</div>
    </Card>
  );
}
