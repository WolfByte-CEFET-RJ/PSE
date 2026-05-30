import { Card } from '../../ui/Card/Card';

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}) {
  return (
    <Card className={`flex flex-col items-center justify-center gap-4 py-10 text-center ${className}`}>
      {icon ? (
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-light text-primary">
          {icon}
        </div>
      ) : null}

      <div>
        <h3 className="font-headline text-[20px] font-bold">{title}</h3>
        {description ? <p className="mt-2 text-text-secondary">{description}</p> : null}
      </div>

      {action ? <div>{action}</div> : null}
    </Card>
  );
}
