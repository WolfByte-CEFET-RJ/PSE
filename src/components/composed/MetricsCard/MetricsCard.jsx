import { Card } from '../../ui/Card/Card';

export function MetricsCard({ metrics = [] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
      {metrics.map((metric) => (
        <Card key={metric.label} className="rounded-lg shadow-sm">
          <h3 className="font-headline text-[36px] font-bold text-primary">
            {metric.value}
          </h3>
          <p className="mt-2 text-text-secondary">{metric.label}</p>
        </Card>
      ))}
    </div>
  );
}

export const MetricsPanel = MetricsCard;
