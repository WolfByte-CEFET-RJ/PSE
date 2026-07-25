import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../app/auth/AuthContext';

export function BottomNavigation({
  items = [],
  activeItem,
  onChange,
  className = '',
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();

  const visibleItems = items.filter(
    (item) => !item.permission || hasPermission(item.permission)
  );

  return (
    <nav
      className={`
        fixed
        right-4
        bottom-4
        left-4
        z-[200]
        rounded-[28px]
        border
        border-white/70
        bg-surface/92
        p-2.5
        shadow-xl
        backdrop-blur-md
        ${className}
      `}
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-1.5">
        {visibleItems.map((item) => {
          const key = item.value ?? item.id ?? item.label;
          const isActive = item.route ? location.pathname === item.route : key === activeItem;

          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                onChange?.(key);

                if (item.route && location.pathname !== item.route) {
                  navigate(item.route);
                }
              }}
              className={`
                flex
                min-h-[62px]
                flex-col
                items-center
                justify-center
                gap-1.5
                rounded-[20px]
                px-2
                py-2
                text-[13px]
                font-medium
                transition-all
                duration-200
                ${isActive
                  ? 'bg-accent-soft text-accent ring-2 ring-accent/80'
                  : 'text-text-secondary hover:bg-surface-muted hover:text-text-primary'}
              `}
            >
              {item.icon ? (
                <span className="flex h-6 w-6 items-center justify-center">
                  {item.icon}
                </span>
              ) : null}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
