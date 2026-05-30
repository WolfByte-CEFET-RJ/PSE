import { Avatar } from '../../ui/Avatar/Avatar';
import { Badge } from '../../ui/Badge/Badge';
import { Card } from '../../ui/Card/Card';

export function UserCard({
  name,
  role,
  status,
  initials,
  avatarSrc,
  className = '',
}) {
  return (
    <Card className={`flex items-center gap-4 ${className}`}>
      <Avatar src={avatarSrc} initials={initials || name?.slice(0, 2)?.toUpperCase()} alt={name} />

      <div className="min-w-0 flex-1">
        <h3 className="truncate text-base font-bold">{name}</h3>
        {role ? <p className="mt-1 text-sm text-text-secondary">{role}</p> : null}
      </div>

      {status ? <Badge variant="primary">{status}</Badge> : null}
    </Card>
  );
}
