export function Avatar({
  src,
  alt = '',
  initials = '?',
  size = 'md',
  className = '',
}) {
  const sizes = {
    sm: 'h-10 w-10 text-sm',
    md: 'h-[52px] w-[52px] text-base',
    lg: 'h-16 w-16 text-lg',
  };

  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${sizes[size] ?? sizes.md} rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`
        ${sizes[size] ?? sizes.md}
        rounded-full
        bg-primary-light
        text-primary
        font-bold
        flex
        items-center
        justify-center
        ${className}
      `}
      aria-label={alt || initials}
    >
      {initials}
    </div>
  );
}
