import { Badge } from '../../ui/Badge/Badge';
import { Button } from '../../ui/Button/Button';
import { Card } from '../../ui/Card/Card';

export function CandidateCard({
  name,
  role,
  status = 'Em andamento',
  actionLabel = 'Visualizar',
  onAction,
  className = '',
}) {
  return (
    <Card className={`flex flex-col gap-5 ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[20px] font-bold">{name}</h3>
          {role ? <p className="mt-1 text-text-secondary">{role}</p> : null}
        </div>

        <Badge variant="primary">{status}</Badge>
      </div>

      <Button fullWidth variant="secondary" onClick={onAction}>
        {actionLabel}
      </Button>
    </Card>
  );
}
