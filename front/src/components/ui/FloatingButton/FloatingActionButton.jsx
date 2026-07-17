import { FloatingButton } from "./FloatingButton";

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" strokeLinecap="round" />
    </svg>
  );
}

export function FloatingActionButton({
  ariaLabel = "Adicionar evento",
  title = "Adicionar evento",
  children,
  className = "",
  ...props
}) {
  return (
    <FloatingButton
      aria-label={ariaLabel}
      title={title}
      className={`h-14 w-14 min-h-0 px-0 py-0 shadow-xl ${className}`}
      {...props}
    >
      {children ?? <PlusIcon />}
    </FloatingButton>
  );
}
