export default function Card({
  children,
  elevated = false,
  padding = 'p-6',
  className = '',
  ...props
}) {
  return (
    <div
      className={[
        'rounded-xl bg-light-surface-card border border-light-outline-variant',
        elevated ? 'shadow-card-elevated' : 'shadow-card',
        padding,
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  )
}
