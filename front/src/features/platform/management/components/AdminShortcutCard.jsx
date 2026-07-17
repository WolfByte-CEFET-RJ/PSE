import { Button } from "../../../../components/ui/Button/Button";
import { Card } from "../../../../components/ui/Card/Card";

export function AdminShortcutCard({
  icon,
  title,
  description,
  actionLabel = "Abrir",
  onAction,
}) {
  return (
    <Card className="flex h-full flex-col rounded-[24px] border-white/70 bg-linear-to-b from-white to-slate-50/90 p-5 shadow-[0_18px_40px_rgba(15,23,42,0.08)]">
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-light text-primary">
        {icon}
      </div>

      <div className="flex flex-1 flex-col">
        <h3 className="font-headline text-[24px] font-bold text-text-primary">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {description}
        </p>
      </div>

      <Button className="mt-6 rounded-[18px]" onClick={onAction}>
        {actionLabel}
      </Button>
    </Card>
  );
}
