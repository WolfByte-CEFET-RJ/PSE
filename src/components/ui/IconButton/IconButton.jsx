export function IconButton({
  children,
  variant = 'ghost',
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-primary text-white hover:bg-primary-hover',
    secondary: 'bg-primary-light text-primary hover:bg-primary-light/80',
    ghost: 'bg-transparent text-primary hover:bg-primary-light/40',
  };

  return (
    <button
      type={type}
      className={`
        inline-flex
        h-11
        w-11
        items-center
        justify-center
        rounded-full
        transition-all
        duration-200
        hover:-translate-y-[1px]
        active:scale-[0.98]
        ${variants[variant] ?? variants.ghost}
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
