import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../context/authContextValue'
import { listAuditLog } from '../services/api'

function formatTimestamp(value) {
  if (!value) return '-'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return String(value)
  }
}

export default function ActivityLogPage() {
  const { session } = useAuth()
  const [rows, setRows] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [adminId, setAdminId] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isOwner = session?.role === 'OWNER'

  const load = useCallback(async (targetPage = 0) => {
    if (!isOwner) return
    setLoading(true)
    setError('')
    try {
      const from = fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined
      const to = toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined
      const data = await listAuditLog({
        adminId: adminId.trim() || undefined,
        from,
        to,
        page: targetPage,
        size: 30,
      })
      setRows(Array.isArray(data?.content) ? data.content : [])
      setPage(Number.isInteger(data?.number) ? data.number : targetPage)
      setTotalPages(Number.isInteger(data?.totalPages) ? data.totalPages : 0)
    } catch (err) {
      setError(err?.message || 'Failed to load activity log.')
    } finally {
      setLoading(false)
    }
  }, [adminId, fromDate, isOwner, toDate])

  useEffect(() => {
    if (!isOwner) return
    let cancelled = false
    const from = fromDate ? new Date(`${fromDate}T00:00:00Z`).toISOString() : undefined
    const to = toDate ? new Date(`${toDate}T23:59:59Z`).toISOString() : undefined
    listAuditLog({ adminId: adminId.trim() || undefined, from, to, page: 0, size: 30 })
      .then((data) => {
        if (cancelled) return
        setRows(Array.isArray(data?.content) ? data.content : [])
        setPage(Number.isInteger(data?.number) ? data.number : 0)
        setTotalPages(Number.isInteger(data?.totalPages) ? data.totalPages : 0)
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Failed to load activity log.')
      })
    return () => { cancelled = true }
  }, [adminId, fromDate, isOwner, toDate])

  if (!isOwner) {
    return (
      <div className="p-6 max-w-4xl">
        <h1 className="font-headline text-headline-md text-light-on-surface mb-2">Activity log</h1>
        <p className="text-body-md text-light-on-surface-muted">
          Only Owner accounts can view the admin activity log.
        </p>
      </div>
    )
  }

  return (
    <div className="p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">Activity log</h1>
          <p className="text-body-md text-light-on-surface-muted">
            Audit trail of administrative actions across buses and drivers.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            load(0)
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="flex flex-col gap-1 text-label-md text-light-on-surface-muted">
            Admin ID
            <input
              type="text"
              value={adminId}
              onChange={(e) => setAdminId(e.target.value)}
              placeholder="All"
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-card text-light-on-surface text-body-md w-28"
            />
          </label>
          <label className="flex flex-col gap-1 text-label-md text-light-on-surface-muted">
            From
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-card text-light-on-surface text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1 text-label-md text-light-on-surface-muted">
            To
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-card text-light-on-surface text-body-md"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-light-primary text-white font-label text-label-md disabled:opacity-60"
          >
            Filter
          </button>
        </form>
      </div>

      {error ? (
        <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-200 text-body-md">
          {error}
        </div>
      ) : null}

      <div className="bg-light-surface-card border border-light-outline-variant rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant text-label-md text-light-on-surface-muted">
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Admin</th>
              <th className="py-3 px-4">College</th>
              <th className="py-3 px-4">Description</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-light-on-surface-muted text-body-md">
                  Loading activity log…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-light-on-surface-muted text-body-md">
                  No activity log entries match these filters.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-light-outline-variant last:border-b-0 text-body-md">
                  <td className="py-3 px-4 whitespace-nowrap text-light-on-surface-muted">
                    {formatTimestamp(row.createdAt)}
                  </td>
                  <td className="py-3 px-4 font-mono text-sm text-light-on-surface">{row.actionType}</td>
                  <td className="py-3 px-4 text-light-on-surface">
                    {row.targetType}{row.targetId != null ? ` #${row.targetId}` : ''}
                  </td>
                  <td className="py-3 px-4 text-light-on-surface-muted">
                    {row.adminId != null ? `#${row.adminId}` : 'System'}
                  </td>
                  <td className="py-3 px-4 text-light-on-surface-muted">
                    {row.collegeId != null ? `#${row.collegeId}` : 'All'}
                  </td>
                  <td className="py-3 px-4 text-light-on-surface">{row.description}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-body-md text-light-on-surface-muted">
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 0 || loading}
              onClick={() => load(page - 1)}
              className="px-3 py-1.5 rounded-lg border border-light-outline-variant disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => load(page + 1)}
              className="px-3 py-1.5 rounded-lg border border-light-outline-variant disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
