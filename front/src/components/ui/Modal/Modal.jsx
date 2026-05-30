import { Card } from '../Card/Card';

export function Modal({
  open = false,
  title,
  children,
  footer,
  onClose,
  className = '',
}) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[400] flex items-center justify-center bg-slate-950/45 p-4"
      onClick={onClose}
      role="presentation"
    >
      <Card
        className={`max-h-[90vh] w-full max-w-xl overflow-y-auto shadow-xl ${className}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {title ? (
              <h2 className="font-headline text-[28px] font-bold leading-[1.2]">
                {title}
              </h2>
            ) : null}
          </div>

          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-background p-2 text-text-secondary transition-colors hover:text-text-primary"
              aria-label="Fechar modal"
            >
              x
            </button>
          ) : null}
        </div>

        <div className="mt-6">{children}</div>

        {footer ? <div className="mt-6">{footer}</div> : null}
      </Card>
    </div>
  );
}
