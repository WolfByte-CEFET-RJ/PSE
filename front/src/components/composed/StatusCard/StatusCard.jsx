import { Badge } from '../../ui/Badge/Badge';
import { Card } from '../../ui/Card/Card';

const statusVariants = {
  sucesso: 'sucesso',
  aviso: 'aviso',
  erro: 'erro',
  importante: 'importante',
  active: 'sucesso',
  pending: 'aviso',
  inactive: 'erro',
};

export function StatusCard({ title, status, children }) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[20px] font-bold">{title}</h3>
        <Badge variant={statusVariants[status] ?? 'importante'}>{status}</Badge>
      </div>

      <div>{children}</div>
    </Card>
  );
}
