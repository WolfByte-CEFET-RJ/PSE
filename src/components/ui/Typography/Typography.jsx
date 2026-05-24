export function Typography({ children, variant = 'body', className = '' }) {
  const variants = {
    display: 'font-headline text-[48px] leading-[1.1] font-bold',
    h1: 'font-headline text-[36px] leading-[1.2] font-bold',
    h2: 'font-headline text-[28px] leading-[1.2] font-bold',
    h3: 'font-headline text-[20px] leading-[1.3] font-bold',
    body: 'font-body text-base leading-relaxed',
    caption: 'font-body text-xs text-text-secondary',
  };

  const tags = {
    display: 'h1',
    h1: 'h1',
    h2: 'h2',
    h3: 'h3',
    body: 'p',
    caption: 'span',
  };

  const Component = tags[variant] ?? 'p';

  return (
    <Component className={`${variants[variant] ?? variants.body} ${className}`}>
      {children}
    </Component>
  );
}
