export function Button({
  children,
  variant = 'primary',
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-primary text-white hover:bg-primary-hover',
    secondary: 'bg-primary-light text-primary hover:bg-primary-light/80',
    ghost: 'bg-transparent text-primary hover:bg-primary-light/40',
    danger: 'bg-error text-white hover:bg-error/90',
  };

  return (
    <button
      type={type}
      className={`
        min-h-[52px]
        rounded-lg
        px-5
        py-3.5
        text-sm
        font-bold
        transition-all
        duration-200
        active:scale-[0.98]
        hover:-translate-y-[1px]
        disabled:cursor-not-allowed
        disabled:opacity-60
        flex
        items-center
        justify-center
        gap-2
        ${variants[variant] ?? variants.primary}
        ${fullWidth ? 'w-full' : ''}
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
