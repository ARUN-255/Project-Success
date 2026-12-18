import { useEffect, useState } from 'react'
import { useAuth } from '../context/authContextValue'
import { listBugReports } from '../services/api'

function formatDate(ts) {
  if (!ts) return '—'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return ts
  return date.toLocaleString()
}

export default function ReportBugPage() {
  const { session } = useAuth()
  const isOwner = session?.role === 'OWNER'

  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(isOwner)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isOwner) return undefined
    let cancelled = false
    listBugReports({ page: 0, size: 50 })
      .then((res) => {
        if (cancelled) return
        const items = Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : []
        setReports(items)
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load bug reports.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOwner])

  if (!isOwner) {
    return (
      <div className="space-y-4">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Bug reports</h1>
        <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-6">
          <p className="font-body text-body-md text-light-on-surface">
            Bug reports are handled by Bronzera Labs.
          </p>
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Bug reports</h1>
        <p className="font-body text-body-md text-light-on-surface-muted mt-1">
          Reports submitted across the driver, student, and admin apps.
        </p>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-body-sm text-error">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-body-sm text-light-on-surface-muted">Loading bug reports...</p>
      ) : reports.length === 0 ? (
        <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-6">
          <p className="text-body-sm text-light-on-surface-muted">No bug reports submitted yet.</p>
        </section>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <article
              key={report.id}
              className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 flex flex-col sm:flex-row gap-4 justify-between"
            >
              <div className="space-y-2 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-label-sm">
                  <span className="font-semibold text-light-on-surface">{report.appName}</span>
                  {report.appVersion ? (
                    <span className="text-light-on-surface-muted">v{report.appVersion}</span>
                  ) : null}
                  {report.deviceInfo ? (
                    <span className="text-light-on-surface-muted">· {report.deviceInfo}</span>
                  ) : null}
                  <span className="text-light-on-surface-muted">· {formatDate(report.createdAt)}</span>
                </div>
                <p className="text-body-sm text-light-on-surface whitespace-pre-wrap">
                  {report.description}
                </p>
              </div>
              {report.screenshotUrl ? (
                <a
                  href={report.screenshotUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0"
                >
                  <img
                    src={report.screenshotUrl}
                    alt={`Screenshot for bug report ${report.id}`}
                    className="w-28 h-28 object-cover rounded-lg border border-light-outline-variant"
                  />
                </a>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
