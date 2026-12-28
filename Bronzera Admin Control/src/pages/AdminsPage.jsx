import { useEffect, useState } from 'react'
import { createAdmin, listAdmins, listColleges, resetAdminPassword, setAdminActive } from '../services/api'

export default function AdminsPage() {
  const [colleges, setColleges] = useState([])
  const [admins, setAdmins] = useState([])
  const [filterCollegeId, setFilterCollegeId] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [collegeId, setCollegeId] = useState('')
  const [resetTarget, setResetTarget] = useState(null)
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function refresh(targetCollege = filterCollegeId) {
    const res = await listAdmins(targetCollege)
    setAdmins(Array.isArray(res) ? res : [])
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([listColleges(), listAdmins('')])
      .then(([cols, adms]) => {
        if (cancelled) return
        setColleges(Array.isArray(cols) ? cols : [])
        setAdmins(Array.isArray(adms) ? adms : [])
      })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load admins.') })
    return () => { cancelled = true }
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    try {
      await createAdmin({
        collegeId: Number(collegeId),
        email,
        password,
        owner: false,
      })
      setEmail('')
      setPassword('')
      setMessage('Admin created.')
      await refresh()
    } catch (err) {
      setError(err?.message || 'Failed to create admin.')
    }
  }

  async function handleReset(e) {
    e.preventDefault()
    if (!resetTarget) return
    setError('')
    setMessage('')
    try {
      await resetAdminPassword(resetTarget.id, newPassword)
      setResetTarget(null)
      setNewPassword('')
      setMessage('Password reset successfully.')
    } catch (err) {
      setError(err?.message || 'Password reset failed.')
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Admins</h2>
          <p className="text-sm text-slate-500">Manage college admins and owner password resets.</p>
        </div>
        <select
          value={filterCollegeId}
          onChange={(e) => {
            setFilterCollegeId(e.target.value)
            refresh(e.target.value).catch((err) => setError(err?.message))
          }}
          className="px-3 py-2 rounded-lg border border-[#2A3744] text-sm bg-[#11171D]"
        >
          <option value="">All colleges</option>
          {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <form onSubmit={handleCreate} className="bg-[#11171D] border border-[#222D37] rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          College
          <select required value={collegeId} onChange={(e) => setCollegeId(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-48 bg-[#11171D]">
            <option value="">Select college</option>
            {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Email
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-56" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Temp password
          <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-44" />
        </label>
        <button type="submit" className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-semibold">Create admin</button>
      </form>

      {message ? <div className="p-3 rounded-lg bg-[#22C55E]/15 text-[#4ADE80] border border-emerald-200 text-sm">{message}</div> : null}
      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div> : null}

      <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#222D37] text-slate-500">
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">College</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id} className="border-b border-slate-100 last:border-b-0">
                <td className="py-3 px-4 text-slate-500">#{a.id}</td>
                <td className="py-3 px-4 font-medium">{a.email}</td>
                <td className="py-3 px-4">{a.collegeId ? `#${a.collegeId}` : 'All'}</td>
                <td className="py-3 px-4">{a.owner ? 'OWNER' : 'ADMIN'}</td>
                <td className="py-3 px-4">{a.active ? 'Active' : 'Inactive'}</td>
                <td className="py-3 px-4 text-right space-x-3">
                  <button type="button" onClick={() => setResetTarget(a)} className="text-teal-700 font-medium">Reset password</button>
                  {!a.owner ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await setAdminActive(a.id, !a.active)
                        await refresh()
                      }}
                      className="text-slate-400"
                    >
                      {a.active ? 'Deactivate' : 'Activate'}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {resetTarget ? (
        <form onSubmit={handleReset} className="bg-[#11171D] border border-[#2A3744] rounded-xl p-4 flex flex-wrap gap-3 items-end">
          <p className="text-sm font-medium text-slate-100 mr-2">Reset password for {resetTarget.email}</p>
          <input
            required
            minLength={8}
            type="password"
            placeholder="New password (min 8)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-56"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-semibold">Confirm reset</button>
          <button type="button" onClick={() => { setResetTarget(null); setNewPassword('') }} className="px-3 py-2 text-sm text-slate-400">Cancel</button>
        </form>
      ) : null}
    </div>
  )
}
