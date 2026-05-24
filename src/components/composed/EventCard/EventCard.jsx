import { Badge } from '../../ui/Badge/Badge';
import { Button } from '../../ui/Button/Button';
import { Card } from '../../ui/Card/Card';

export function EventCard({ type, title, date, buttonText }) {
  return (
    <Card className="flex flex-col gap-5">
      <Badge>{type}</Badge>

      <div>
        <h3 className="text-[20px] font-bold">{title}</h3>
        <p className="mt-1.5 text-text-secondary">{date}</p>
      </div>

      <Button fullWidth>{buttonText}</Button>
    </Card>
  );
}
