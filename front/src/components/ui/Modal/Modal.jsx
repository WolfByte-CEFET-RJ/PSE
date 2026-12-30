import { Card } from '../Card/Card';

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}

export function Modal({
  open = false,
  isOpen = false,
  title,
  children,
  footer,
  onClose,
  className = '',
  bodyClassName = '',
  footerClassName = '',
  showCloseButton = true,
  position = 'center',
}) {
  // DIDÁTICO: Aceita tanto `open` (padrão) quanto `isOpen` para manter compatibilidade
  // com todas as telas que abrem modais no projeto.
  if (!open && !isOpen) {
    return null;
  }

  const containerPosition =
    position === 'bottom'
      ? 'items-end sm:items-center'
      : 'items-center';

  const panelRadius =
    position === 'bottom'
      ? 'rounded-t-[32px] rounded-b-none sm:rounded-[32px]'
      : '';

  return (
    <div
      className={`fixed inset-0 z-[400] flex justify-center bg-slate-950/45 p-0 sm:p-4 ${containerPosition}`}
      onClick={onClose}
      role="presentation"
    >
      <Card
        className={`flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden border-white/70 bg-surface shadow-xl ${panelRadius} ${className}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border/70 pb-5">
          <div className="min-w-0">
            {title ? (
              <h2 className="font-headline text-[28px] font-bold leading-[1.2]">
                {title}
              </h2>
            ) : null}
          </div>

          {onClose && showCloseButton ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-background p-2 text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
              aria-label="Fechar modal"
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>

        <div className={`mt-6 min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>
          {children}
        </div>

        {footer ? (
          <div className={`mt-6 border-t border-border/70 pt-5 ${footerClassName}`}>
            {footer}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
