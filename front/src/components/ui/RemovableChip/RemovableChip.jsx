import { TagChip } from "../TagChip/TagChip";

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      aria-hidden="true"
    >
      <path d="M7 7l10 10M17 7 7 17" strokeLinecap="round" />
    </svg>
  );
}

export function RemovableChip({
  children,
  onRemove,
  removeLabel = "Remover item",
  className = "",
  ...props
}) {
  return (
    <TagChip className={`gap-2 pr-2 ${className}`} {...props}>
      <span className="min-w-0 truncate">{children}</span>

      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="
          inline-flex
          h-6
          w-6
          shrink-0
          items-center
          justify-center
          rounded-full
          text-primary
          transition-colors
          duration-200
          hover:bg-primary/10
        "
      >
        <CloseIcon />
      </button>
    </TagChip>
  );
}
