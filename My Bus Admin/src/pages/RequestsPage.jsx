import { useCallback, useEffect, useMemo, useState } from 'react'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { listAlerts, listColleges, listRequests, resolveAlert } from '../services/api'

function todayIso() {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const ALERT_TYPE_LABELS = {
  MISSED_START: 'Missed start',
  AUTO_ENDED: 'Auto-ended',
  BUS_NOT_RUNNING: 'Bus not running',
}

export default function RequestsPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(session?.collegeId ? String(session.collegeId) : '')
  const [date, setDate] = useState(todayIso)

  const [requests, setRequests] = useState([])
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [expandedKeys, setExpandedKeys] = useState(() => new Set())
  const [resolvingId, setResolvingId] = useState(null)

  useEffect(() => {
    if (!isOwnerWithoutCollege) return undefined
    let cancelled = false
    listColleges()
      .then((items) => {
        if (cancelled || !Array.isArray(items)) return
        setColleges(items)
        if (items.length > 0) {
          setSelectedCollegeId((prev) => prev || String(items[0].id))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege])

  const loadData = useCallback(async () => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return
    const collegeParam = isOwnerWithoutCollege ? selectedCollegeId : undefined
    try {
      const [reqItems, alertItems] = await Promise.all([
        listRequests({ collegeId: collegeParam, date }),
        listAlerts({ collegeId: collegeParam }),
      ])
      setRequests(Array.isArray(reqItems) ? reqItems : [])
      setAlerts(Array.isArray(alertItems) ? alertItems : [])
      setError(null)
    } catch (err) {
      setError(err?.message || 'Failed to load requests and alerts.')
    } finally {
      setLoading(false)
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, date])

  useEffect(() => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return undefined
    const id = setTimeout(() => {
      loadData()
    }, 0)
    return () => clearTimeout(id)
  }, [loadData, isOwnerWithoutCollege, selectedCollegeId])

  const groupedRequests = useMemo(() => {
    const map = new Map()
    for (const item of requests) {
      const key = `${item.routeId}:${item.tripType}`
      if (!map.has(key)) {
        map.set(key, {
          key,
          routeId: item.routeId,
          routeName: item.routeName || `Route #${item.routeId}`,
          tripType: item.tripType,
          students: [],
        })
      }
      map.get(key).students.push(item)
    }
    return Array.from(map.values()).sort((a, b) => b.students.length - a.students.length)
  }, [requests])

  const toggleExpand = (key) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const handleResolveAlert = async (alertId) => {
    setResolvingId(alertId)
    try {
      await resolveAlert(alertId)
      setAlerts((prev) => prev.filter((a) => a.id !== alertId))
      toast.success('Alert resolved.')
    } catch (err) {
      toast.error(err?.message || 'Failed to resolve alert.')
    } finally {
      setResolvingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Requests & Alerts</h1>
          <p className="font-body text-body-md text-light-on-surface-muted mt-1">
            Review student "Bus not running" requests grouped by route and resolve open alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {isOwnerWithoutCollege ? (
            <select
              aria-label="Select college"
              value={selectedCollegeId}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
              className="rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 text-body-sm text-light-on-surface"
            >
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          ) : null}
          <Input
            label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-body-sm text-error">
          {error}
        </div>
      ) : null}

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-4">
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Bus not running requests ({requests.length})
        </h2>
        {loading ? (
          <p className="text-body-sm text-light-on-surface-muted">Loading requests...</p>
        ) : groupedRequests.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted">No student requests for {date}.</p>
        ) : (
          <div className="divide-y divide-light-outline-variant/60">
            {groupedRequests.map((group) => {
              const isExpanded = expandedKeys.has(group.key)
              return (
                <div key={group.key} className="py-3">
                  <button
                    type="button"
                    onClick={() => toggleExpand(group.key)}
                    className="w-full flex items-center justify-between text-left gap-4"
                  >
                    <div>
                      <p className="text-body-md font-semibold text-light-on-surface">{group.routeName}</p>
                      <p className="text-label-sm text-light-on-surface-muted">{group.tripType}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-0.5 rounded-full text-label-sm font-medium bg-warning/15 text-warning border border-warning/40">
                        {group.students.length} {group.students.length === 1 ? 'student' : 'students'}
                      </span>
                      <span className="text-label-sm text-primary font-medium">
                        {isExpanded ? 'Hide' : 'Show students'}
                      </span>
                    </div>
                  </button>

                  {isExpanded ? (
                    <ul className="mt-3 pl-4 border-l-2 border-light-outline-variant space-y-1.5 text-body-sm">
                      {group.students.map((st) => (
                        <li key={st.id} className="flex items-center justify-between text-light-on-surface">
                          <span>
                            {st.studentName} <span className="text-light-on-surface-muted">({st.regNo})</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-4">
        <h2 className="font-headline text-headline-sm text-light-on-surface">
          Open alerts ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted">No unresolved alerts.</p>
        ) : (
          <div className="divide-y divide-light-outline-variant/60">
            {alerts.map((alert) => (
              <div key={alert.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-body-sm font-semibold text-light-on-surface">
                    {ALERT_TYPE_LABELS[alert.alertType] || alert.alertType}
                  </p>
                  <p className="text-label-sm text-light-on-surface-muted">
                    Route #{alert.routeId} · {alert.tripType || '—'} · {alert.alertDate}
                    {alert.requestCount ? ` · ${alert.requestCount} requests` : ''}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  loading={resolvingId === alert.id}
                  onClick={() => handleResolveAlert(alert.id)}
                >
                  Resolve
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
