import { useEffect, useState } from 'react'
import { listAuditLog } from '../services/api'

export default function ActivityLogPage() {
  const [rows, setRows] = useState([])
  const [adminId, setAdminId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    listAuditLog({ adminId: adminId.trim() || undefined })
      .then((res) => { if (!cancelled) setRows(Array.isArray(res?.content) ? res.content : []) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load activity log.') })
    return () => { cancelled = true }
  }, [adminId])

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Global Activity Log</h2>
          <p className="text-sm text-slate-500">Cross-college audit trail of admin and owner actions.</p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-400">
          Filter by Admin ID
          <input value={adminId} onChange={(e) => setAdminId(e.target.value)} placeholder="All" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-32 bg-[#11171D]" />
        </label>
      </div>
      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div> : null}
      <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#222D37] text-slate-500">
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Admin</th>
              <th className="py-3 px-4">College</th>
              <th className="py-3 px-4">Description</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="py-6 text-center text-slate-500">No entries found.</td></tr>
            ) : rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-100 last:border-b-0">
                <td className="py-3 px-4 whitespace-nowrap text-slate-500">{new Date(row.createdAt).toLocaleString()}</td>
                <td className="py-3 px-4 font-mono text-xs">{row.actionType}</td>
                <td className="py-3 px-4">{row.targetType}{row.targetId != null ? ` #${row.targetId}` : ''}</td>
                <td className="py-3 px-4">{row.adminId != null ? `#${row.adminId}` : 'System'}</td>
                <td className="py-3 px-4">{row.collegeId != null ? `#${row.collegeId}` : 'All'}</td>
                <td className="py-3 px-4">{row.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
