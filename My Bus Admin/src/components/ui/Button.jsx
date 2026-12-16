const VARIANT_CLASSES = {
  primary:
    'bg-gradient-to-r from-sunrise-orange via-sunrise-amber to-sunrise-gold text-light-on-surface shadow-sunrise hover:brightness-105 focus-visible:ring-sunrise-orange',
  secondary:
    'bg-light-surface-card border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container focus-visible:ring-live',
  danger:
    'bg-error text-on-live hover:brightness-110 focus-visible:ring-error',
  ghost:
    'bg-transparent text-light-on-surface-muted hover:bg-light-surface-container hover:text-light-on-surface focus-visible:ring-live',
}

const SIZE_CLASSES = {
  sm: 'px-3.5 py-2 text-label-md rounded-lg',
  md: 'px-5 py-2.5 text-label-lg rounded-lg',
  lg: 'px-5 py-3.5 text-label-lg rounded-lg',
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  icon = null,
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-2 font-label transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      ].join(' ')}
      {...props}
    >
      {loading ? (
        <span
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
          aria-hidden="true"
        />
      ) : icon ? (
        <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  )
}
