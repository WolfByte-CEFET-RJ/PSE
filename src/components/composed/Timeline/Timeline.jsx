import { Card } from '../../ui/Card/Card';

export function Timeline({ items = [], title = 'Timeline', className = '' }) {
  return (
    <Card className={className}>
      <div className="mb-6">
        <h3 className="font-headline text-[20px] font-bold">{title}</h3>
      </div>

      <div className="space-y-5">
        {items.map((item, index) => (
          <div key={item.id ?? `${item.title}-${index}`} className="flex gap-4">
            <div className="flex flex-col items-center">
              <div className="mt-1 h-3 w-3 rounded-full bg-primary" />
              {index < items.length - 1 ? <div className="mt-2 h-full w-px bg-border" /> : null}
            </div>

            <div className="pb-2">
              <p className="text-sm font-semibold text-text-secondary">{item.time}</p>
              <h4 className="mt-1 text-base font-bold text-text-primary">{item.title}</h4>
              {item.description ? (
                <p className="mt-1 text-sm text-text-secondary">{item.description}</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
