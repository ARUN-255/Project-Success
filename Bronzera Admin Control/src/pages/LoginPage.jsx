import { useState } from 'react'
import { loginOwner, setSession } from '../services/api'

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await loginOwner({ email, password })
      if (res?.role !== 'OWNER') {
        setError('This portal is restricted to Bronzera Owner accounts.')
        return
      }
      const session = { token: res.token, role: res.role, email: res.email || email.trim(), adminId: res.adminId }
      setSession(session)
      onLogin(session)
    } catch (err) {
      setError(err?.message || 'Sign in failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#0D1318] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#11171D] rounded-2xl shadow-sm border border-[#222D37] p-8">
        <p className="text-xs uppercase tracking-widest text-teal-600 font-semibold">Bronzera</p>
        <h1 className="text-2xl font-bold text-white mt-1">Owner Control</h1>
        <p className="text-sm text-slate-500 mt-1">Cross-college management portal.</p>

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-300">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#2A3744] focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-slate-300">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#2A3744] focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </label>
          {error ? (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-500/40 rounded-lg px-3 py-2">
              {error}
            </div>
          ) : null}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-[#22C55E] hover:bg-teal-700 text-white font-semibold disabled:opacity-60"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  )
}
