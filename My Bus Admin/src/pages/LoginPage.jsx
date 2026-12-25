import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import { useAuth } from '../context/authContextValue'
import { getApiBaseUrl } from '../services/api'

const PORTAL_FEATURES = [
  {
    title: 'Fleet Control',
    desc: 'Manage buses, drivers & schedules',
    badge: 'My College Bus',
  },
  {
    title: 'Live GPS',
    desc: 'Real-time route map & trip status',
    badge: 'My Bus Tracker',
  },
  {
    title: 'Instant Alerts',
    desc: 'Broadcast notices & resolve delays',
    badge: 'Announcements',
  },
  {
    title: 'CSV Imports',
    desc: 'Bulk upload drivers & students fast',
    badge: 'Directory Sync',
  },
]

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
      setSubmitError(err?.message || 'Could not submit access request.')
    } finally {
      setSubmitting(false)
    }
  }

  const banner = submitError
    ? { title: 'Sign in failed', message: submitError }
    : sessionNotice

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <nav className="sticky top-0 z-20 h-16 px-6 lg:px-10 bg-white/95 backdrop-blur border-b border-emerald-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 48 48" className="w-7 h-7" fill="none" aria-hidden="true">
              <path d="M24 5c-3.3 0-6 2.6-6 5.8 0 4.1 6 9.7 6 9.7s6-5.6 6-9.7C30 7.6 27.3 5 24 5Zm0 8a2.2 2.2 0 1 1 0-4.4 2.2 2.2 0 0 1 0 4.4Z" fill="#10B981" />
              <rect x="10" y="21" width="28" height="17" rx="5" fill="#10B981" />
              <rect x="14" y="24.5" width="20" height="7" rx="2" fill="#FFFFFF" />
              <circle cx="15.5" cy="34.5" r="1.6" fill="#FFFFFF" />
              <circle cx="32.5" cy="34.5" r="1.6" fill="#FFFFFF" />
              <rect x="13" y="38" width="4.5" height="3.5" rx="1.5" fill="#059669" />
              <rect x="30.5" y="38" width="4.5" height="3.5" rx="1.5" fill="#059669" />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="font-headline text-base font-bold text-slate-900 block">My Bus Admin</span>
            <span className="text-[11px] font-medium text-emerald-700 block">Transport Office Portal</span>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <span className="hover:text-emerald-700 transition-colors cursor-default">Live GPS</span>
          <span className="hover:text-emerald-700 transition-colors cursor-default">Routes</span>
          <span className="hover:text-emerald-700 transition-colors cursor-default">Alerts</span>
          <span className="hover:text-emerald-700 transition-colors cursor-default">CSV Import</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { setMode('request'); setSubmitError(null); setFieldErrors({}) }}
            className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg text-sm font-medium text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 transition"
          >
            Request access
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setSubmitError(null); setFieldErrors({}) }}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm transition"
          >
            Log in
          </button>
        </div>
      </nav>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2">
        <section className="bg-gradient-to-br from-[#22C55E] via-[#10B981] to-[#059669] p-6 sm:p-8 lg:p-10 flex flex-col justify-center text-white">
          <div className="w-full max-w-xl mx-auto flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <span className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 border border-white/30 text-xs font-semibold tracking-wide">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                Real-Time Campus Fleet Platform
              </span>
              <h1 className="font-display text-3xl lg:text-4xl font-bold leading-tight text-white">
                Run your college buses with confidence
              </h1>
              <p className="text-sm lg:text-base text-white/90 leading-relaxed">
                Track every bus live, manage morning & evening routes, send instant alerts, and sync students & drivers from one clean workspace.
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-white/30 bg-white shadow-xl transition-transform duration-300 hover:scale-[1.01]">
              <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 bg-slate-50">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800">Live Route Tracker</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    On Time
                  </span>
                </div>
                <span className="text-[10px] font-medium text-slate-400">Live GPS</span>
              </div>
              <svg viewBox="0 0 460 175" className="w-full h-auto block bg-[#F3FAF6]" aria-hidden="true">
                <path d="M0 38 H460 M0 88 H460 M0 138 H460 M68 0 V175 M172 0 V175 M282 0 V175 M386 0 V175" stroke="#DCEFE4" strokeWidth="5" />
                <path d="M24 0 L132 175 M230 0 L345 175 M0 120 L460 36" stroke="#E6F4EC" strokeWidth="4" />
                <path d="M62 58 C128 138, 198 128, 248 90 C300 52, 360 76, 404 128" stroke="#10B981" strokeWidth="10" strokeOpacity="0.2" strokeLinecap="round" fill="none" />
                <path d="M62 58 C128 138, 198 128, 248 90 C300 52, 360 76, 404 128" stroke="#10B981" strokeWidth="4.5" strokeLinecap="round" fill="none" />
                <circle cx="62" cy="58" r="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
                <circle cx="248" cy="90" r="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
                <circle cx="404" cy="128" r="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
                <circle cx="166" cy="118" r="24" fill="#10B981" fillOpacity="0.16" />
                <circle cx="166" cy="118" r="15" fill="#10B981" fillOpacity="0.28" />
                <rect x="148" y="106" width="36" height="22" rx="11" fill="#059669" stroke="#FFFFFF" strokeWidth="2" />
                <rect x="156" y="111" width="20" height="8" rx="2" fill="#FFFFFF" />
                <circle cx="160" cy="122.5" r="1.4" fill="#FFFFFF" />
                <circle cx="172" cy="122.5" r="1.4" fill="#FFFFFF" />
                <rect x="28" y="28" width="90" height="22" rx="6" fill="#FFFFFF" stroke="#D1FAE5" />
                <text x="73" y="42.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#065F46">Stop 01 · North</text>
                <rect x="206" y="60" width="84" height="22" rx="6" fill="#FFFFFF" stroke="#D1FAE5" />
                <text x="248" y="74.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#065F46">Stop 02 · Gate</text>
                <rect x="348" y="140" width="94" height="22" rx="6" fill="#FFFFFF" stroke="#D1FAE5" />
                <text x="395" y="154.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#065F46">Stop 03 · Campus</text>
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {PORTAL_FEATURES.map((item) => (
                <div
                  key={item.title}
                  className="p-4 rounded-xl bg-white/15 border border-white/25 backdrop-blur-sm transition-all duration-200 hover:bg-white/25 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-headline text-base font-semibold text-white">{item.title}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white whitespace-nowrap">
                      {item.badge}
                    </span>
                  </div>
                  <p className="text-xs text-white/85 leading-snug">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <main className="p-6 sm:p-8 lg:p-12 flex flex-col items-center justify-center bg-gradient-to-b from-white to-emerald-50/40">
          <Card elevated padding="p-8" className="w-full max-w-md flex flex-col gap-5 border border-emerald-100">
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

            <div role="tablist" aria-label="Authentication mode" className="flex gap-2 p-1 rounded-lg bg-emerald-50 border border-emerald-200">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => { setMode('login'); setSubmitError(null); setFieldErrors({}) }}
                className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                  mode === 'login'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:text-emerald-700'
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
                  mode === 'request'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-slate-600 hover:text-emerald-700'
                }`}
              >
                Request access
              </button>
            </div>

            <header className="flex flex-col gap-1">
              <h2 className="font-headline text-2xl font-bold text-slate-900">
                {mode === 'login' ? 'Welcome back' : 'Request admin access'}
              </h2>
              <p className="font-body text-sm text-slate-500">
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

              <Button
                type="submit"
                size="lg"
                loading={submitting}
                className="w-full mt-1 !bg-none !bg-emerald-500 hover:!bg-emerald-600 !text-white !border-0 !shadow-sm focus:!ring-emerald-400/40"
              >
                {mode === 'login'
                  ? (submitting ? 'Signing in...' : 'Sign in')
                  : (submitting ? 'Submitting...' : 'Submit access request')}
              </Button>
            </form>

            <p className="text-xs text-slate-500 text-center">
              Admin sessions remain active for 12 hours before requiring re-authentication.
            </p>
          </Card>
        </main>
      </div>
    </div>
  )
}
