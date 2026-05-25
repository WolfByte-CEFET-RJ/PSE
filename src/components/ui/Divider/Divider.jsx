export function Divider({ orientation = 'horizontal', className = '' }) {
  const isVertical = orientation === 'vertical';

  return (
    <div
      className={`
        shrink-0
        bg-border
        ${isVertical ? 'h-full w-px self-stretch' : 'h-px w-full'}
        ${className}
      `}
      role="separator"
      aria-orientation={orientation}
    />
  );
}
