import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import { useAuth } from '../context/authContextValue'

export default function LoginPage() {
  const { isAuthenticated, login, sessionNotice, clearSessionNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) {
    return <Navigate to="/buses" replace />
  }

  const destination = location.state?.from && location.state.from !== '/login' ? location.state.from : '/buses'

  const validate = () => {
    const errors = {}
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      errors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.'
    } else if (trimmedEmail.length > 200) {
      errors.email = 'Email must be 200 characters or fewer.'
    }

    if (!password) {
      errors.password = 'Password is required.'
    } else if (password.length > 100) {
      errors.password = 'Password must be 100 characters or fewer.'
    }
    return errors
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    clearSessionNotice()
    setSubmitError(null)

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      await login({ email, password })
      navigate(destination, { replace: true })
    } catch (err) {
      setSubmitError(err?.message || 'Unable to sign in. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const banner = submitError
    ? { title: 'Sign-in failed', message: submitError }
    : sessionNotice

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-light-surface text-light-on-surface">
      <section className="lg:col-span-5 bg-gradient-to-br from-sunrise-orange via-sunrise-amber to-sunrise-gold p-8 lg:p-12 flex flex-col justify-between text-light-on-surface">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-light-surface-card shadow-[0_8px_20px_-4px_rgba(27,20,80,0.16)] flex items-center justify-center">
            <span
              className="material-symbols-outlined text-[28px] text-sunrise-orange"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              directions_bus
            </span>
          </div>
          <div>
            <span className="font-headline text-headline-md text-light-on-surface block leading-none">
              My Bus Admin
            </span>
            <span className="font-label text-label-md text-light-on-primary-container">
              Transport Office Portal
            </span>
          </div>
        </div>

        <div className="my-10 max-w-md flex flex-col gap-6">
          <h1 className="font-display text-display-lg text-light-on-surface">
            Run your college buses with confidence
          </h1>
          <p className="font-body text-body-lg text-light-on-primary-container">
            Manage your college bus fleet, monitor routes, and support campus transport operations from one calm workspace.
          </p>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-light-surface-card border border-light-warm-border shadow-[0_8px_24px_-4px_rgba(27,20,80,0.08)]">
              <span className="font-headline text-headline-md text-light-on-surface block">Fleet Control</span>
              <span className="font-body text-body-md text-light-on-surface-muted">
                Synced with My College Bus
              </span>
            </div>
            <div className="p-4 rounded-xl bg-light-surface-card border border-light-warm-border shadow-[0_8px_24px_-4px_rgba(27,20,80,0.08)]">
              <span className="font-headline text-headline-md text-light-on-surface block">Live GPS</span>
              <span className="font-body text-body-md text-light-on-surface-muted">
                Powered by My Bus Tracker
              </span>
            </div>
          </div>
        </div>

        <p className="font-label text-label-md text-light-on-primary-container">
          Bronzera Labs · College Transport Operations
        </p>
      </section>

      <main className="lg:col-span-7 p-8 lg:p-12 flex flex-col items-center justify-center bg-light-surface">
        <Card elevated padding="p-8" className="w-full max-w-lg flex flex-col gap-6">
          {banner ? (
            <div
              role="alert"
              className="p-4 rounded-lg bg-error-container border border-error flex items-start gap-3"
            >
              <span className="material-symbols-outlined text-[22px] text-error shrink-0 mt-0.5" aria-hidden="true">
                error
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-lg text-on-error-container">{banner.title}</span>
                <span className="font-body text-body-md text-on-error-container">{banner.message}</span>
              </div>
            </div>
          ) : null}

          <header className="flex flex-col gap-1.5">
            <h2 className="font-headline text-headline-lg text-light-on-surface">Welcome back</h2>
            <p className="font-body text-body-md text-light-on-surface-muted">
              Sign in with your college transport office admin account.
            </p>
          </header>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <Input
              label="Admin email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="admin@college.edu.in"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }))
              }}
              error={fieldErrors.email}
            />

            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }))
              }}
              error={fieldErrors.password}
            />

            <Button type="submit" size="lg" loading={submitting} className="w-full mt-2">
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="font-body text-label-md text-light-on-surface-muted text-center">
            Admin sessions remain active for 12 hours before requiring re-authentication.
          </p>
        </Card>
      </main>
    </div>
  )
}
