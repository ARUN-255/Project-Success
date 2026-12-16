import { useCallback, useMemo, useRef, useState } from 'react'
import { ToastContext } from './toastContextValue'

const TONE_STYLES = {
  success: {
    container: 'bg-success-container border-success/40 text-on-success-container',
    icon: 'check_circle',
    iconColor: 'text-success',
  },
  error: {
    container: 'bg-error-container border-error/40 text-on-error-container',
    icon: 'error',
    iconColor: 'text-error',
  },
  warning: {
    container: 'bg-warning-container border-warning/40 text-on-warning-container',
    icon: 'warning',
    iconColor: 'text-warning',
  },
  info: {
    container: 'bg-live-container border-live/30 text-on-live-container',
    icon: 'info',
    iconColor: 'text-live',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const nextId = useRef(1)

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (message, variant = 'info', duration = 4000) => {
      const id = nextId.current++
      setToasts((prev) => [...prev, { id, message, variant }])
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss]
  )

  const api = useMemo(
    () => ({
      success: (message, duration) => push(message, 'success', duration),
      error: (message, duration) => push(message, 'error', duration),
      warning: (message, duration) => push(message, 'warning', duration),
      info: (message, duration) => push(message, 'info', duration),
      dismiss,
    }),
    [push, dismiss]
  )

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-5 right-5 z-[60] flex flex-col gap-3 w-full max-w-sm pointer-events-none"
      >
        {toasts.map((item) => {
          const tone = TONE_STYLES[item.variant] || TONE_STYLES.info
          return (
            <div
              key={item.id}
              role="status"
              className={[
                'pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-lg border shadow-card-elevated transition-all duration-surface-enter ease-surface-enter',
                tone.container,
              ].join(' ')}
            >
              <span className={['material-symbols-outlined text-[20px] shrink-0 mt-0.5', tone.iconColor].join(' ')} aria-hidden="true">
                {tone.icon}
              </span>
              <p className="font-label text-label-md flex-1">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="opacity-70 hover:opacity-100 shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
