export function Tabs({
  tabs = [],
  activeTab,
  onChange,
  className = '',
}) {
  return (
    <div
      className={`
        inline-flex
        w-fit
        rounded-full
        border
        border-border
        bg-surface
        p-1
        shadow-sm
        ${className}
      `}
    >
      {tabs.map((tab) => {
        const key = tab.value ?? tab.id ?? tab.label;
        const isActive = key === activeTab;

        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange?.(key)}
            className={`
              rounded-full
              px-4
              py-2
              text-sm
              font-semibold
              transition-all
              duration-200
              ${isActive ? 'bg-primary text-white shadow-sm' : 'text-text-secondary hover:text-text-primary'}
            `}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
