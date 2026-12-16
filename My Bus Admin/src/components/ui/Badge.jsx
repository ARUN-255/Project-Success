const BADGE_VARIANTS = {
  success: 'bg-success-container text-on-success-container',
  live: 'bg-live-container text-live',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  primary: 'bg-light-primary-container text-light-on-primary-container border border-light-warm-border',
  neutral: 'bg-light-surface-container text-light-on-surface-muted',
}

const DOT_COLORS = {
  success: 'bg-success',
  live: 'bg-live',
  warning: 'bg-warning',
  error: 'bg-error',
  primary: 'bg-sunrise-orange',
  neutral: 'bg-light-on-surface-muted',
}

export default function Badge({
  children,
  variant = 'neutral',
  dot = false,
  className = '',
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 px-3 py-1 rounded-badge font-label text-label-md whitespace-nowrap',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral,
        className,
      ].join(' ')}
    >
      {dot ? (
        <span
          className={['w-2 h-2 rounded-full shrink-0', DOT_COLORS[variant] || DOT_COLORS.neutral].join(' ')}
          aria-hidden="true"
        />
      ) : null}
      <span>{children}</span>
    </span>
  )
}
