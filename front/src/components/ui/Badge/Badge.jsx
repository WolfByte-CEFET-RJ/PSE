export function Badge({ children, variant = 'importante', className = '' }) {
  const variants = {
    importante: 'bg-primary-light text-primary',
    sucesso: 'bg-success-light text-success',
    aviso: 'bg-warning-light text-warning',
    erro: 'bg-error-light text-error',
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
        ${variants[variant] ?? variants.importante}
        ${className}
      `}
    >
      {children}
    </span>
  );
}
