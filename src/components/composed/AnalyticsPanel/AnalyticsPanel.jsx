import { Card } from '../../ui/Card/Card';

export function AnalyticsPanel({
  title = 'Analytics',
  description,
  metrics = [],
  className = '',
}) {
  return (
    <Card className={className}>
      <div className="mb-6">
        <h3 className="font-headline text-[20px] font-bold">{title}</h3>
        {description ? <p className="mt-1 text-text-secondary">{description}</p> : null}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-lg border border-border bg-background p-4">
            <p className="text-sm text-text-secondary">{metric.label}</p>
            <p className="mt-2 font-headline text-[28px] font-bold text-primary">{metric.value}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
