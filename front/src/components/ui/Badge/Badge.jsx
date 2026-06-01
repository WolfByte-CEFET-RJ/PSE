export function Badge({ children, variant = 'primary', className = '' }) {
  const variants = {
    primary: 'bg-primary-light text-primary',
    success: 'bg-success-light text-success',
    warning: 'bg-warning-light text-warning',
    error: 'bg-error-light text-error',
    info: 'bg-info-light text-info',
  };

  return (
    <span
      className={`
        inline-flex
        w-fit
        items-center
        justify-center
        gap-1.5
        rounded-full
        px-3
        py-1.5
        text-xs
        font-bold
        ${variants[variant] ?? variants.primary}
        ${className}
      `}
    >
      {children}
    </span>
  );
}
