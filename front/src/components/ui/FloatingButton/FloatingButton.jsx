export function FloatingButton({
  children,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      className={`
        fixed
        right-6
        bottom-6
        z-[300]
        inline-flex
        min-h-[56px]
        items-center
        justify-center
        gap-2
        rounded-full
        bg-primary
        px-5
        py-4
        text-sm
        font-bold
        text-white
        shadow-lg
        transition-all
        duration-200
        hover:-translate-y-[2px]
        hover:bg-primary-hover
        active:scale-[0.98]
        ${className}
      `}
      {...props}
    >
      {children}
    </button>
  );
}
