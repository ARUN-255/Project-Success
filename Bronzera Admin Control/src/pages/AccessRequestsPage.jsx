import { useEffect, useState } from 'react'
import {
  approveAccessRequest,
  denyAccessRequest,
  generateInviteCode,
  listAccessRequests,
  listInviteCodes,
} from '../services/api'

export default function AccessRequestsPage() {
  const [codes, setCodes] = useState([])
  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')
  const [latestCode, setLatestCode] = useState('')

  async function refresh() {
    const [c, r] = await Promise.all([listInviteCodes(), listAccessRequests()])
    setCodes(Array.isArray(c) ? c : [])
    setRequests(Array.isArray(r) ? r : [])
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([listInviteCodes(), listAccessRequests()])
      .then(([c, r]) => {
        if (cancelled) return
        setCodes(Array.isArray(c) ? c : [])
        setRequests(Array.isArray(r) ? r : [])
      })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load access requests.') })
    return () => { cancelled = true }
  }, [])

  async function handleGenerate() {
    setError('')
    try {
      const created = await generateInviteCode(7)
      setLatestCode(created.code)
      await refresh()
    } catch (err) {
      setError(err?.message || 'Failed to generate code.')
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Access Requests &amp; Invite Codes</h2>
          <p className="text-sm text-slate-500">Generate 6-character codes for new college admins and approve pending requests.</p>
        </div>
        <button type="button" onClick={handleGenerate} className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-semibold">
          Generate 6-char code
        </button>
      </div>

      {latestCode ? (
        <div className="p-4 rounded-xl bg-teal-50 border border-[#22C55E]/40 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase text-teal-700 font-semibold">New invite code</p>
            <p className="text-2xl font-mono font-bold text-teal-900 tracking-widest mt-1">{latestCode}</p>
          </div>
          <button type="button" onClick={() => navigator.clipboard?.writeText(latestCode)} className="px-3 py-1.5 rounded-lg bg-[#11171D] border border-[#22C55E]/40 text-sm font-medium text-[#4ADE80]">
            Copy
          </button>
        </div>
      ) : null}

      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div> : null}

      <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
        <h3 className="px-4 py-3 font-semibold text-white border-b border-[#222D37]">Admin Access Requests</h3>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#222D37] text-slate-500">
              <th className="py-3 px-4">Applicant</th>
              <th className="py-3 px-4">College</th>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-slate-500">No access requests yet.</td></tr>
            ) : requests.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
                <td className="py-3 px-4">
                  <div className="font-medium text-white">{r.name}</div>
                  <div className="text-xs text-slate-500">{r.email}</div>
                </td>
                <td className="py-3 px-4">{r.collegeName}</td>
                <td className="py-3 px-4 font-mono">{r.inviteCode}</td>
                <td className="py-3 px-4">{r.status}</td>
                <td className="py-3 px-4 text-right space-x-2">
                  {r.status === 'PENDING' ? (
                    <>
                      <button type="button" onClick={async () => { await approveAccessRequest(r.id); await refresh() }} className="text-emerald-700 font-medium">Approve</button>
                      <button type="button" onClick={async () => { await denyAccessRequest(r.id); await refresh() }} className="text-red-700 font-medium">Deny</button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
        <h3 className="px-4 py-3 font-semibold text-white border-b border-[#222D37]">Recent Invite Codes</h3>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#222D37] text-slate-500">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Expires</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {codes.length === 0 ? (
              <tr><td colSpan={3} className="py-6 text-center text-slate-500">No invite codes generated yet.</td></tr>
            ) : codes.map((c) => (
              <tr key={c.id} className="border-b border-slate-100 last:border-b-0">
                <td className="py-3 px-4 font-mono font-semibold">{c.code}</td>
                <td className="py-3 px-4 text-slate-400">{new Date(c.expiresAt).toLocaleString()}</td>
                <td className="py-3 px-4">{c.usedAt ? 'Used' : 'Available'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
