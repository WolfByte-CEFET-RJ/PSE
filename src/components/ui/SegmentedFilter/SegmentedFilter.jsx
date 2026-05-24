export function SegmentedFilter({
  items = [],
  activeItem,
  onChange,
  className = '',
}) {
  return (
    <div
      className={`
        inline-flex
        w-full
        max-w-md
        items-center
        gap-2
        rounded-full
        bg-surface
        p-2
        shadow-sm
        ring-1
        ring-border/70
        ${className}
      `}
    >
      {items.map((item) => {
        const key = item.value ?? item.id ?? item.label;
        const isActive = key === activeItem;

        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange?.(key)}
            className={`
              min-h-[44px]
              flex-1
              rounded-full
              px-4
              py-2
              text-sm
              font-semibold
              transition-all
              duration-200
              ${isActive
                ? 'bg-accent-soft text-accent shadow-sm'
                : 'text-accent hover:bg-accent-soft/70'}
            `}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
