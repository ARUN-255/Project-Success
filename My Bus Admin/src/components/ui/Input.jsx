import { forwardRef, useId } from 'react'

const Input = forwardRef(function Input(
  {
    label,
    id,
    error,
    helperText,
    leftIcon,
    rightElement,
    tabular = false,
    className = '',
    containerClassName = '',
    ...props
  },
  ref
) {
  const generatedId = useId()
  const inputId = id || generatedId
  const errorId = error ? `${inputId}-error` : undefined

  return (
    <div className={['flex flex-col gap-1.5', containerClassName].join(' ')}>
      {label ? (
        <label htmlFor={inputId} className="font-label text-label-md text-light-on-surface">
          {label}
        </label>
      ) : null}
      <div className="relative flex items-center">
        {leftIcon ? (
          <span
            className="material-symbols-outlined text-[20px] text-light-on-surface-muted absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errorId}
          className={[
            'w-full px-4 py-2.5 rounded-lg bg-light-surface border text-body-md text-light-on-surface placeholder:text-light-on-surface-muted/70 transition-colors duration-state-change focus:outline-none focus:ring-2',
            leftIcon ? 'pl-11' : '',
            rightElement ? 'pr-11' : '',
            tabular ? 'tabular-nums' : '',
            error
              ? 'border-error focus:border-error focus:ring-error/25'
              : 'border-light-outline-variant focus:border-live focus:ring-live/20',
            className,
          ].join(' ')}
          {...props}
        />
        {rightElement ? <div className="absolute right-3 flex items-center">{rightElement}</div> : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="font-label text-label-sm text-error">
          {error}
        </p>
      ) : helperText ? (
        <p className="font-body text-label-sm text-light-on-surface-muted">{helperText}</p>
      ) : null}
    </div>
  )
})

export default Input
