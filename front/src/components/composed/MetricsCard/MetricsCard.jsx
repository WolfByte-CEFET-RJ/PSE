import { Card } from '../../ui/Card/Card';

export function MetricsCard({ metrics = [] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
      {metrics.map((metric) => (
        <Card key={metric.label} className="flex flex-col justify-between rounded-lg shadow-sm">
          <h3 className="font-headline text-[32px] font-bold leading-tight text-primary break-words">
            {metric.value}
          </h3>
          <div className="mt-2">
            <p className="text-sm font-medium text-text-secondary">{metric.label}</p>
            {metric.description && (
              <p className="mt-0.5 text-xs text-text-secondary/80">{metric.description}</p>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export const MetricsPanel = MetricsCard;
