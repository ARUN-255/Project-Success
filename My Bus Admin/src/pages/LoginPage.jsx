import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { useAuth } from '../context/authContextValue'
import { getApiBaseUrl } from '../services/api'

const PORTAL_FEATURES = [
  {
    title: 'Bus Control',
    desc: 'Buses, drivers & schedules',
    badge: 'My College Bus',
  },
  {
    title: 'Live GPS',
    desc: 'Real-time map & trip status',
    badge: 'My Bus Tracker',
  },
  {
    title: 'Instant Alerts',
    desc: 'Notices & incident triage',
    badge: 'Announcements',
  },
  {
    title: 'CSV Imports',
    desc: 'Bulk upload rosters in seconds',
    badge: 'Directory',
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
    <div className="min-h-screen flex flex-col bg-[#080C10] text-slate-100">
      <nav className="sticky top-0 z-20 h-16 px-6 lg:px-10 bg-[#0D1318]/95 backdrop-blur border-b border-[#1E2832] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#22C55E] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(34,197,94,0.28)]">
            <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
              <path d="M24 6c-3 0-5.4 2.4-5.4 5.2 0 3.8 5.4 8.8 5.4 8.8s5.4-5 5.4-8.8C29.4 8.4 27 6 24 6Zm0 7.2a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z" fill="#052010" />
              <rect x="11" y="21" width="26" height="16" rx="4.5" fill="#052010" />
              <rect x="15" y="24.5" width="18" height="6.5" rx="1.8" fill="#22C55E" />
              <circle cx="16" cy="34" r="1.5" fill="#22C55E" />
              <circle cx="32" cy="34" r="1.5" fill="#22C55E" />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="font-headline text-base font-bold text-white block">My Bus Admin</span>
            <span className="font-body text-[11px] font-medium text-[#22C55E] block">Transport Office Portal</span>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-6 font-body text-sm font-medium text-slate-400">
          <span className="hover:text-white transition-colors cursor-default">Live GPS</span>
          <span className="hover:text-white transition-colors cursor-default">Routes</span>
          <span className="hover:text-white transition-colors cursor-default">Alerts</span>
          <span className="hover:text-white transition-colors cursor-default">CSV Import</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { setMode('request'); setSubmitError(null); setFieldErrors({}) }}
            className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-[#172028] transition"
          >
            Request access
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setSubmitError(null); setFieldErrors({}) }}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#052010] transition"
          >
            Log in
          </button>
        </div>
      </nav>

      <div className="flex-1 grid grid-cols-1 md:grid-cols-2">
        <section className="relative overflow-hidden bg-[#0E151B] border-b md:border-b-0 md:border-r border-[#1E2832] p-6 sm:p-8 lg:p-12 flex flex-col justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#22C55E]/10 blur-3xl"
          />
          <div className="relative w-full max-w-xl mx-auto flex flex-col gap-6">
            <div className="flex flex-col gap-3">
              <span className="inline-flex w-fit items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#22C55E]">
                <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                Fleet Console · Live
              </span>
              <h1 className="font-display text-3xl lg:text-5xl font-bold leading-tight text-white">
                Run your college buses with confidence.
              </h1>
              <p className="font-body text-sm lg:text-base text-slate-400 leading-relaxed max-w-lg">
                Real-time fleet telemetry, route scheduling, student rosters, and incident triage in one console.
              </p>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[#23303B] bg-[#11181F] shadow-[0_18px_40px_rgba(0,0,0,0.4)] transition-all duration-300 hover:border-[#22C55E]/50">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1E2832] bg-[#0D1318]">
                <div className="flex items-center gap-2">
                  <span className="font-headline text-xs font-semibold text-white">My College Bus</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#22C55E]/15 text-[#4ADE80] text-[10px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                    On Time
                  </span>
                </div>
                <span className="font-body text-[10px] font-medium text-slate-500">Live GPS</span>
              </div>
              <svg viewBox="0 0 460 184" className="w-full h-auto block bg-[#0B1116]" aria-hidden="true">
                <defs>
                  <radialGradient id="busHeadlight" cx="0%" cy="50%" r="100%">
                    <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Terrain: water body & campus green zone */}
                <path d="M0 150 Q48 134 92 160 T166 184 L0 184 Z" fill="#0E1E2C" />
                <path d="M352 96 Q396 86 436 108 Q452 126 460 152 L460 184 L344 184 Q336 138 352 96 Z" fill="#0E2019" />

                {/* Subtle building footprints */}
                <g fill="#121C25" stroke="#18242F" strokeWidth="0.6">
                  <rect x="16" y="66" width="22" height="14" rx="2" />
                  <rect x="44" y="72" width="16" height="10" rx="2" />
                  <rect x="92" y="20" width="26" height="14" rx="2" />
                  <rect x="124" y="24" width="18" height="12" rx="2" />
                  <rect x="118" y="54" width="28" height="16" rx="2" />
                  <rect x="152" y="58" width="16" height="14" rx="2" />
                  <rect x="104" y="138" width="26" height="16" rx="2" />
                  <rect x="136" y="146" width="20" height="12" rx="2" />
                  <rect x="196" y="138" width="24" height="18" rx="2" />
                  <rect x="228" y="132" width="18" height="14" rx="2" />
                  <rect x="268" y="18" width="28" height="16" rx="2" />
                  <rect x="304" y="22" width="20" height="12" rx="2" />
                  <rect x="280" y="114" width="26" height="14" rx="2" />
                  <rect x="312" y="106" width="18" height="22" rx="2" />
                  <rect x="366" y="24" width="24" height="14" rx="2" />
                  <rect x="398" y="34" width="28" height="16" rx="2" />
                  <rect x="418" y="62" width="24" height="18" rx="2" />
                </g>

                {/* Secondary local streets */}
                <path
                  d="M0 44 L96 18 L184 50 L294 24 L460 66 M0 112 L106 96 M192 184 L236 108 L338 144 M330 0 L372 184 M82 0 L68 184"
                  stroke="#17232E"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                />

                {/* Arterial highway SH 50 (straight segments with subtle corners) */}
                <path
                  d="M0 116 L62 116 L236 82 L334 82 L404 132 L460 132"
                  stroke="#090E13"
                  strokeWidth="16"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M0 116 L62 116 L236 82 L334 82 L404 132 L460 132"
                  stroke="#202D3A"
                  strokeWidth="12"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M0 116 L62 116 L236 82 L334 82 L404 132 L460 132"
                  stroke="#334659"
                  strokeWidth="1"
                  strokeDasharray="6 6"
                  strokeLinejoin="round"
                  fill="none"
                />

                {/* Blue route line locked dead-center onto SH 50 */}
                <path
                  d="M62 116 L236 82 L334 82 L404 132"
                  stroke="#2563EB"
                  strokeWidth="10"
                  strokeOpacity="0.22"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M62 116 L236 82 L334 82 L404 132"
                  stroke="#DBEAFE"
                  strokeWidth="6"
                  strokeOpacity="0.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M62 116 L236 82 L334 82 L404 132"
                  stroke="#2563EB"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />

                {/* Stop markers seated directly on the road */}
                <circle cx="62" cy="116" r="5.5" fill="#22C55E" stroke="#0B1116" strokeWidth="2.5" />
                <circle cx="248" cy="82" r="5.5" fill="#22C55E" stroke="#0B1116" strokeWidth="2.5" />
                <circle cx="404" cy="132" r="6" fill="#22C55E" stroke="#0B1116" strokeWidth="2.5" />

                {/* Realistic yellow top-down college bus aligned dead-center on SH 50 */}
                <g transform="translate(162.9, 96.3) rotate(-11.1)">
                  {/* Soft yellow live halo */}
                  <circle cx="0" cy="0" r="22" fill="#FACC15" fillOpacity="0.14" />
                  <circle cx="0" cy="0" r="14" fill="#FACC15" fillOpacity="0.22" />
                  {/* Subtle headlight beam */}
                  <polygon points="18,-6 36,-13 36,13 18,6" fill="url(#busHeadlight)" />
                  {/* Side mirrors */}
                  <rect x="9" y="-11.5" width="3" height="2.5" rx="0.8" fill="#CA8A04" />
                  <rect x="9" y="9" width="3" height="2.5" rx="0.8" fill="#CA8A04" />
                  {/* Yellow bus body */}
                  <rect x="-18" y="-9.5" width="36" height="19" rx="4.5" fill="#FACC15" stroke="#92400E" strokeWidth="1.4" />
                  {/* Roof panel sheen */}
                  <rect x="-15" y="-7.2" width="22" height="14.4" rx="2.5" fill="#FDE047" stroke="#EAB308" strokeWidth="0.7" />
                  {/* Two roof AC / vent hatches */}
                  <rect x="-11.5" y="-4.5" width="6.5" height="9" rx="1.4" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="0.8" />
                  <rect x="-2.5" y="-4.5" width="6.5" height="9" rx="1.4" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="0.8" />
                  {/* Front windshield */}
                  <path d="M10.5 -7.2 Q15 -7.2 15.6 -3.5 L15.6 3.5 Q15 7.2 10.5 7.2 Z" fill="#1E293B" />
                  {/* Rear window strip */}
                  <rect x="-16.4" y="-5.8" width="2.2" height="11.6" rx="1" fill="#1E293B" fillOpacity="0.85" />
                  {/* Headlights */}
                  <circle cx="17.2" cy="-5.2" r="1.2" fill="#FEF9C3" />
                  <circle cx="17.2" cy="5.2" r="1.2" fill="#FEF9C3" />
                </g>

                {/* Subtle road label */}
                <rect x="348" y="66" width="28" height="12" rx="3" fill="#131C24" stroke="#23303B" strokeWidth="0.7" />
                <text x="362" y="74.8" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="#94A3B8">SH 50</text>

                {/* Stop label pills */}
                <rect x="20" y="82" width="84" height="22" rx="6" fill="#131C24" fillOpacity="0.95" stroke="#23303B" />
                <text x="62" y="96.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#E2E8F0">Tiruvallur</text>

                <rect x="188" y="47" width="120" height="22" rx="6" fill="#131C24" fillOpacity="0.95" stroke="#23303B" />
                <text x="248" y="61.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#E2E8F0">Kanagamachathiram</text>

                <rect x="356" y="147" width="90" height="22" rx="6" fill="#131C24" fillOpacity="0.95" stroke="#23303B" />
                <text x="401" y="161.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#E2E8F0">GRT College</text>
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {PORTAL_FEATURES.map((item) => (
                <div
                  key={item.title}
                  className="p-4 rounded-xl bg-[#131B22] border border-[#222D37] transition-all duration-200 hover:border-[#22C55E]/50 hover:-translate-y-0.5 hover:bg-[#17212A]"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-headline text-sm font-semibold text-white">{item.title}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#22C55E]/15 text-[#4ADE80] whitespace-nowrap">
                      {item.badge}
                    </span>
                  </div>
                  <p className="font-body text-xs text-slate-400">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <main className="p-6 sm:p-8 lg:p-12 flex flex-col items-center justify-center bg-[#080C10]">
          <div className="w-full max-w-md rounded-2xl bg-[#11171D] border border-[#222D37] p-8 shadow-[0_24px_50px_rgba(0,0,0,0.45)] flex flex-col gap-5">
            {banner ? (
              <div
                role="alert"
                className="p-4 rounded-lg bg-red-950/60 border border-red-500/50 flex items-start gap-3"
              >
                <span className="material-symbols-outlined text-[22px] text-red-400 shrink-0 mt-0.5" aria-hidden="true">
                  error
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-lg text-red-200">{banner.title}</span>
                  <span className="font-body text-body-md text-red-300">{banner.message}</span>
                </div>
              </div>
            ) : null}

            {requestNotice ? (
              <div
                role="status"
                className="p-4 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#86EFAC] text-sm font-medium"
              >
                {requestNotice}
              </div>
            ) : null}

            <div role="tablist" aria-label="Authentication mode" className="flex gap-2 p-1 rounded-lg bg-[#0B1015] border border-[#1F2933]">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => { setMode('login'); setSubmitError(null); setFieldErrors({}) }}
                className={`flex-1 py-2 text-sm font-semibold rounded-md transition ${
                  mode === 'login'
                    ? 'bg-[#22C55E] text-[#052010] shadow-sm'
                    : 'text-slate-400 hover:text-white'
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
                    ? 'bg-[#22C55E] text-[#052010] shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Request access
              </button>
            </div>

            <header className="flex flex-col gap-1">
              <h2 className="font-headline text-2xl font-bold text-white">
                {mode === 'login' ? 'Welcome back' : 'Request admin access'}
              </h2>
              <p className="font-body text-sm text-slate-400">
                {mode === 'login'
                  ? 'Authenticate with your college transport office admin account.'
                  : 'Enter the 6-character invite code provided by the platform owner.'}
              </p>
            </header>

            <form
              onSubmit={mode === 'login' ? handleSubmit : handleRequestAccess}
              noValidate
              className="flex flex-col gap-4 [&_label]:!text-slate-300 [&_input]:!bg-[#0B1015] [&_input]:!text-white [&_input]:!border-[#26323D] [&_input::placeholder]:!text-slate-500 [&_input:focus]:!border-[#22C55E]"
            >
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
                className="w-full mt-1 !bg-none !bg-[#22C55E] hover:!bg-[#16A34A] !text-[#052010] !font-semibold !border-0 !shadow-[0_0_24px_rgba(34,197,94,0.22)] focus:!ring-[#22C55E]/40"
              >
                {mode === 'login'
                  ? (submitting ? 'Signing in...' : 'Sign in')
                  : (submitting ? 'Submitting...' : 'Submit access request')}
              </Button>
            </form>

            <p className="font-body text-xs text-slate-500 text-center">
              Admin sessions remain active for 12 hours before requiring re-authentication.
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}
