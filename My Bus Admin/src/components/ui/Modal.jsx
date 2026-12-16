import { useEffect, useId } from 'react'

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
}

export default function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  role = 'dialog',
  borderTone = 'default',
}) {
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-on-surface/40"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.()
        }
      }}
    >
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        className={[
          'w-full p-6 rounded-xl bg-light-surface-card shadow-modal text-light-on-surface border transition-all duration-surface-enter ease-surface-enter',
          borderTone === 'error' ? 'border-error' : 'border-light-outline-variant',
          SIZE_CLASSES[size] || SIZE_CLASSES.md,
        ].join(' ')}
      >
        {title ? (
          <header className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 id={titleId} className="font-headline text-headline-md text-light-on-surface">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="font-body text-body-md text-light-on-surface-muted mt-1">
                  {description}
                </p>
              ) : null}
            </div>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-9 h-9 rounded-lg border border-light-outline-variant flex items-center justify-center text-light-on-surface-muted hover:bg-light-surface-container hover:text-light-on-surface shrink-0"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            ) : null}
          </header>
        ) : null}

        <div>{children}</div>

        {footer ? <footer className="flex justify-end gap-3 pt-5">{footer}</footer> : null}
      </div>
    </div>
  )
}
