export function Checkbox({
  label,
  className = '',
  inputClassName = '',
  ...props
}) {
  return (
    <label className={`inline-flex items-center gap-3 text-sm text-text-primary ${className}`}>
      <input
        type="checkbox"
        className={`
          h-5
          w-5
          rounded-[6px]
          border
          border-border
          text-primary
          focus:ring-4
          focus:ring-primary/10
          ${inputClassName}
        `}
        {...props}
      />
      {label ? <span>{label}</span> : null}
    </label>
  );
}
