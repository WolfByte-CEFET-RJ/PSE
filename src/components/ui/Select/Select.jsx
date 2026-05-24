export function Select({
  className = '',
  options = [],
  placeholder = 'Selecione uma opcao',
  children,
  ...props
}) {
  return (
    <select
      className={`
        w-full
        min-h-[52px]
        rounded-lg
        border
        border-border
        bg-background
        px-4
        py-3.5
        text-sm
        text-text-primary
        outline-none
        transition-all
        duration-200
        focus:border-primary
        focus:ring-4
        focus:ring-primary/10
        ${className}
      `}
      {...props}
    >
      {placeholder ? <option value="">{placeholder}</option> : null}
      {options.map((option) => {
        const value = typeof option === 'string' ? option : option.value;
        const label = typeof option === 'string' ? option : option.label;

        return (
          <option key={value} value={value}>
            {label}
          </option>
        );
      })}
      {children}
    </select>
  );
}
