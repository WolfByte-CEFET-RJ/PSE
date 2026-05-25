import { Badge } from '../../ui/Badge/Badge';
import { Button } from '../../ui/Button/Button';
import { Card } from '../../ui/Card/Card';

const statusVariants = {
  open: 'success',
  pending: 'warning',
  closed: 'error',
};

export function DynamicGroupCard({
  groupName,
  membersCount,
  status = 'open',
  actionLabel = 'Abrir grupo',
  onAction,
  className = '',
}) {
  return (
    <Card className={`flex flex-col gap-5 ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[20px] font-bold">{groupName}</h3>
          <p className="mt-1 text-text-secondary">{membersCount} participantes</p>
        </div>

        <Badge variant={statusVariants[status] ?? 'primary'}>{status}</Badge>
      </div>

      <Button fullWidth onClick={onAction}>
        {actionLabel}
      </Button>
    </Card>
  );
}
