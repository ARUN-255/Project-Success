import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import { useAuth } from '../context/authContextValue'
import { getApiBaseUrl } from '../services/api'

export default function LoginPage() {
  const { isAuthenticated, login, sessionNotice, clearSessionNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [mode, setMode] = useState('login')
  const [inviteCode, setInviteCode] = useState('')
  const [fullName, setFullName] = useState('')
  const [requestNotice, setRequestNotice] = useState(null)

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

  const handleRequestAccess = async (event) => {
    event.preventDefault()
    clearSessionNotice()
    setSubmitError(null)
    setRequestNotice(null)

    const code = inviteCode.trim().toUpperCase()
    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim()
    const errors = {}
    if (code.length !== 6) errors.inviteCode = 'Enter the 6-character invite code.'
    if (!trimmedName) errors.fullName = 'Full name is required.'
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.'
    }
    if (!password || password.length < 8) {
      errors.password = 'Password must be at least 8 characters.'
    }
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const response = await fetch(`${getApiBaseUrl()}/api/v1/auth/admin/request-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inviteCode: code,
          name: trimmedName,
          email: trimmedEmail,
          password,
        }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(data?.message || `Request failed (${response.status})`)
      }
      setRequestNotice('Access request submitted. An owner will review and approve your account.')
      setMode('login')
      setInviteCode('')
      setFullName('')
      setPassword('')
    } catch (err) {
      setSubmitError(err?.message || 'Unable to submit access request.')
    } finally {
      setSubmitting(false)
    }
  }

  const banner = submitError
    ? { title: 'Sign-in failed', message: submitError }
    : sessionNotice

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2 bg-white text-slate-900">
      <section className="bg-gradient-to-br from-[#00A8FF] via-[#0095E8] to-[#007ACC] p-8 lg:p-12 flex flex-col justify-between text-white">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-white shadow-md flex items-center justify-center shrink-0">
            <svg viewBox="0 0 48 48" className="w-9 h-9" fill="none" aria-hidden="true">
              <path d="M24 5c-3.3 0-6 2.6-6 5.8 0 4.1 6 9.7 6 9.7s6-5.6 6-9.7C30 7.6 27.3 5 24 5Zm0 8a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4Z" fill="#00A8FF" />
              <rect x="10" y="21" width="28" height="17" rx="5" fill="#00A8FF" />
              <rect x="14" y="24.5" width="20" height="7" rx="2" fill="#FFFFFF" />
              <circle cx="15.5" cy="34.5" r="1.6" fill="#FFFFFF" />
              <circle cx="32.5" cy="34.5" r="1.6" fill="#FFFFFF" />
              <rect x="13" y="38" width="4.5" height="3.5" rx="1.5" fill="#008EE0" />
              <rect x="30.5" y="38" width="4.5" height="3.5" rx="1.5" fill="#008EE0" />
            </svg>
          </div>
          <div>
            <span className="font-headline text-headline-md text-white block leading-none">
              My Bus Admin
            </span>
            <span className="font-label text-label-md text-white/85">
              Transport Office Portal
            </span>
          </div>
        </div>

        <div className="my-10 max-w-md flex flex-col gap-6">
          <h1 className="font-display text-display-lg text-white">
            Run your college buses with confidence
          </h1>
          <p className="font-body text-body-lg text-white/90">
            Manage your college bus fleet, monitor routes, and support campus transport operations from one calm workspace.
          </p>

          <div className="rounded-2xl overflow-hidden border border-white/25 bg-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 bg-slate-50/80">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-800">Live Route Tracker</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  On Time
                </span>
              </div>
              <span className="text-[10px] font-medium text-slate-400">Live GPS</span>
            </div>
            <svg viewBox="0 0 420 190" className="w-full h-auto block bg-[#F4F7FA]" aria-hidden="true">
              <path d="M0 42 H420 M0 96 H420 M0 150 H420 M64 0 V190 M158 0 V190 M254 0 V190 M348 0 V190" stroke="#E2E8F0" strokeWidth="5" />
              <path d="M22 0 L120 190 M210 0 L320 190 M0 130 L420 40" stroke="#E9EEF4" strokeWidth="4" />
              <path d="M58 64 C118 148, 178 138, 224 98 C272 58, 326 84, 366 138" stroke="#00A8FF" strokeWidth="10" strokeOpacity="0.2" strokeLinecap="round" fill="none" />
              <path d="M58 64 C118 148, 178 138, 224 98 C272 58, 326 84, 366 138" stroke="#00A8FF" strokeWidth="4.5" strokeLinecap="round" fill="none" />
              <circle cx="58" cy="64" r="6" fill="#00A8FF" stroke="#FFFFFF" strokeWidth="2.5" />
              <circle cx="224" cy="98" r="6" fill="#00A8FF" stroke="#FFFFFF" strokeWidth="2.5" />
              <circle cx="366" cy="138" r="6" fill="#00A8FF" stroke="#FFFFFF" strokeWidth="2.5" />
              <circle cx="152" cy="128" r="24" fill="#00A8FF" fillOpacity="0.14" />
              <circle cx="152" cy="128" r="15" fill="#00A8FF" fillOpacity="0.25" />
              <rect x="134" y="116" width="36" height="22" rx="11" fill="#00A8FF" stroke="#FFFFFF" strokeWidth="2" />
              <rect x="142" y="121" width="20" height="8" rx="2" fill="#FFFFFF" />
              <circle cx="146" cy="132.5" r="1.4" fill="#FFFFFF" />
              <circle cx="158" cy="132.5" r="1.4" fill="#FFFFFF" />
              <rect x="30" y="34" width="84" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" />
              <text x="72" y="48.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#1E293B">Stop 01 · North</text>
              <rect x="184" y="68" width="82" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" />
              <text x="225" y="82.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#1E293B">Stop 02 · Gate</text>
              <rect x="312" y="150" width="90" height="22" rx="6" fill="#FFFFFF" stroke="#E2E8F0" />
              <text x="357" y="164.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#1E293B">Stop 03 · Campus</text>
            </svg>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-1">
            <div className="p-4 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm">
              <span className="font-headline text-headline-md text-white block">Fleet Control</span>
              <span className="font-body text-body-md text-white/85">
                Synced with My College Bus
              </span>
            </div>
            <div className="p-4 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm">
              <span className="font-headline text-headline-md text-white block">Live GPS</span>
              <span className="font-body text-body-md text-white/85">
                Powered by My Bus Tracker
              </span>
            </div>
          </div>
        </div>

        <div aria-hidden="true" />
      </section>

      <main className="p-8 lg:p-12 flex flex-col items-center justify-center bg-white">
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

          {requestNotice ? (
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium"
            >
              {requestNotice}
            </div>
          ) : null}

          <div role="tablist" aria-label="Account access mode" className="flex gap-2 p-1 rounded-lg bg-light-surface border border-light-warm-border">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => { setMode('login'); setSubmitError(null); setFieldErrors({}) }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                mode === 'login' ? 'bg-[#00A8FF] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'request'}
              onClick={() => { setMode('request'); setSubmitError(null); setFieldErrors({}) }}
              className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                mode === 'request' ? 'bg-[#00A8FF] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Request access
            </button>
          </div>

          <header className="flex flex-col gap-1.5">
            <h2 className="font-headline text-headline-lg text-light-on-surface">
              {mode === 'login' ? 'Welcome back' : 'Request admin access'}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-muted">
              {mode === 'login'
                ? 'Sign in with your college transport office admin account.'
                : 'Enter the 6-character invite code provided by the platform owner.'}
            </p>
          </header>

          <form onSubmit={mode === 'login' ? handleSubmit : handleRequestAccess} noValidate className="flex flex-col gap-4">
            {mode === 'request' ? (
              <>
                <Input
                  label="6-character invite code"
                  name="inviteCode"
                  type="text"
                  maxLength={6}
                  placeholder="ABC123"
                  value={inviteCode}
                  onChange={(e) => {
                    setInviteCode(e.target.value.toUpperCase())
                    if (fieldErrors.inviteCode) setFieldErrors((prev) => ({ ...prev, inviteCode: undefined }))
                  }}
                  error={fieldErrors.inviteCode}
                />
                <Input
                  label="Full name"
                  name="fullName"
                  type="text"
                  placeholder="Your full name"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value)
                    if (fieldErrors.fullName) setFieldErrors((prev) => ({ ...prev, fullName: undefined }))
                  }}
                  error={fieldErrors.fullName}
                />
              </>
            ) : null}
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

            <Button type="submit" size="lg" loading={submitting} className="w-full mt-2 !bg-none !bg-[#00A8FF] hover:!bg-[#008EE0] !text-white !border-0 !shadow-none focus:!ring-[#00A8FF]/40">
              {mode === 'login'
                ? (submitting ? 'Signing in...' : 'Sign in')
                : (submitting ? 'Submitting...' : 'Submit access request')}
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
