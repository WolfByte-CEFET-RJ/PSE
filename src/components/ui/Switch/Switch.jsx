export function Switch({
  checked = false,
  onChange,
  label,
  className = '',
  disabled = false,
  ...props
}) {
  const handleClick = () => {
    if (!disabled) {
      onChange?.(!checked);
    }
  };

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={handleClick}
        className={`
          relative
          inline-flex
          h-8
          w-14
          items-center
          rounded-full
          transition-colors
          duration-200
          ${checked ? 'bg-primary' : 'bg-border'}
          ${disabled ? 'cursor-not-allowed opacity-60' : ''}
        `}
        {...props}
      >
        <span
          className={`
            inline-block
            h-6
            w-6
            rounded-full
            bg-white
            shadow-sm
            transition-transform
            duration-200
            ${checked ? 'translate-x-7' : 'translate-x-1'}
          `}
        />
      </button>

      {label ? <span className="text-sm text-text-primary">{label}</span> : null}
    </div>
  );
}
