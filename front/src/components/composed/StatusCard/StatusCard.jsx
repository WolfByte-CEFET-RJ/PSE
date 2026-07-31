import { Badge } from '../../ui/Badge/Badge';
import { Card } from '../../ui/Card/Card';

const statusVariants = {
  success: 'success',
  warning: 'warning',
  error: 'error',
  primary: 'primary',
  active: 'success',
  pending: 'warning',
  inactive: 'error',
};

export function StatusCard({ title, status, badgeText, children }) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[20px] font-bold">{title}</h3>
        <Badge variant={statusVariants[status] ?? 'primary'}>{badgeText ?? status}</Badge>
      </div>

      <div>{children}</div>
    </Card>
  );
}
