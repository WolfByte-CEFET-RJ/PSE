export function DashboardHeader({ title, subtitle, initials }) {
  return (
    <header className="mb-1 flex w-full items-center justify-between gap-6">
      <div>
        <h1 className="font-headline text-[32px] font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-text-secondary">{subtitle}</p> : null}
      </div>

      <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-primary-light font-bold text-primary">
        {initials}
      </div>
    </header>
  );
}
