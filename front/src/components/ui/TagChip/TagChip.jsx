export function TagChip({ children, className = "", ...props }) {
  return (
    <span
      className={`
        inline-flex
        min-h-[36px]
        items-center
        rounded-full
        bg-primary-light
        px-4
        py-2
        text-sm
        font-semibold
        text-primary
        shadow-sm
        ${className}
      `}
      {...props}
    >
      {children}
    </span>
  );
}
