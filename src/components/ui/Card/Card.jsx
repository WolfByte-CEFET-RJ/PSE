export function Card({ children, className = '', ...props }) {
  return (
    <div
      className={`
        w-full
        rounded-xl
        border
        border-border
        bg-surface
        p-6
        shadow-md
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  );
}
