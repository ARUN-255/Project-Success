import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'

const LiveFleetMap = lazy(() => import('../components/LiveFleetMap'))
import Button from '../components/ui/Button'
import ErrorBoundary from '../components/ui/ErrorBoundary'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { getLiveDashboard, listAlerts, listColleges, resolveAlert } from '../services/api'

const POLL_BASE_MS = 10000
const POLL_MAX_MS = 60000

const STATUS_META = {
  RUNNING: { label: 'Running', chipClass: 'bg-success/15 text-success border-success/40' },
  SIGNAL_LOST: { label: 'Signal lost', chipClass: 'bg-warning/15 text-warning border-warning/40' },
  NOT_STARTED_LATE: { label: 'Not started late', chipClass: 'bg-error/15 text-error border-error/40' },
  SCHEDULED: { label: 'Scheduled', chipClass: 'bg-light-surface-container text-light-on-surface-muted border-light-outline-variant' },
  NOT_RUNNING_TODAY: { label: 'Not running today', chipClass: 'bg-light-surface-container/60 text-light-on-surface-muted border-light-outline-variant/60' },
}

const ALERT_TYPE_LABELS = {
  MISSED_START: 'Missed start',
  AUTO_ENDED: 'Auto-ended',
  BUS_NOT_RUNNING: 'Bus not running',
}

export default function DashboardPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(session?.collegeId ? String(session.collegeId) : '')

  const [dashboard, setDashboard] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null)
  const [secondsAgo, setSecondsAgo] = useState(0)

  const [statusFilter, setStatusFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('status')
  const [sortDir, setSortDir] = useState('asc')
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [resolvingId, setResolvingId] = useState(null)

  const backoffRef = useRef(POLL_BASE_MS)
  const timerRef = useRef(null)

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

  const fetchSnapshot = useCallback(async () => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return
    const collegeParam = isOwnerWithoutCollege ? selectedCollegeId : undefined
    try {
      const [liveData, alertsData] = await Promise.all([
        getLiveDashboard({ collegeId: collegeParam }),
        listAlerts({ collegeId: collegeParam }),
      ])
      setDashboard(liveData)
      setAlerts(Array.isArray(alertsData) ? alertsData : [])
      setError(null)
      setLastUpdatedAt(Date.now())
      setSecondsAgo(0)
      backoffRef.current = POLL_BASE_MS
    } catch (err) {
      setError(err?.message || 'Failed to load live dashboard.')
      backoffRef.current = Math.min(POLL_MAX_MS, backoffRef.current * 2)
    } finally {
      setLoading(false)
    }
  }, [isOwnerWithoutCollege, selectedCollegeId])

  useEffect(() => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return undefined
    let cancelled = false

    const scheduleNext = () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(async () => {
        if (cancelled) return
        if (!document.hidden) {
          await fetchSnapshot()
        }
        if (!cancelled) scheduleNext()
      }, backoffRef.current)
    }

    timerRef.current = setTimeout(async () => {
      if (cancelled) return
      await fetchSnapshot()
      if (!cancelled) scheduleNext()
    }, 0)

    const onVisibilityChange = () => {
      if (!document.hidden && !cancelled) {
        fetchSnapshot()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      if (timerRef.current) clearTimeout(timerRef.current)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [fetchSnapshot, isOwnerWithoutCollege, selectedCollegeId])

  useEffect(() => {
    if (!lastUpdatedAt) return undefined
    const id = setInterval(() => {
      setSecondsAgo(Math.max(0, Math.floor((Date.now() - lastUpdatedAt) / 1000)))
    }, 1000)
    return () => clearInterval(id)
  }, [lastUpdatedAt])

  const handleResolveAlert = async (alertId) => {
    setResolvingId(alertId)
    try {
      await resolveAlert(alertId)
      setAlerts((prev) => prev.filter((a) => a.id !== alertId))
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              summary: {
                ...prev.summary,
                openAlerts: Math.max(0, (prev.summary?.openAlerts ?? 1) - 1),
              },
            }
          : prev
      )
      toast.success('Alert resolved.')
    } catch (err) {
      toast.error(err?.message || 'Failed to resolve alert.')
    } finally {
      setResolvingId(null)
    }
  }

  const toggleSort = (key) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir('asc')
    }
  }

  const routes = useMemo(() => dashboard?.routes || [], [dashboard])
  const summary = dashboard?.summary || {
    running: 0,
    signalLost: 0,
    notStartedLate: 0,
    scheduled: 0,
    notRunningToday: 0,
    openAlerts: 0,
  }

  const filteredAndSortedRoutes = useMemo(() => {
    const filtered = statusFilter === 'ALL'
      ? routes
      : routes.filter((r) => r.status === statusFilter)

    const order = {
      RUNNING: 1,
      SIGNAL_LOST: 2,
      NOT_STARTED_LATE: 3,
      SCHEDULED: 4,
      NOT_RUNNING_TODAY: 5,
    }

    return [...filtered].sort((a, b) => {
      let cmp
      if (sortBy === 'routeName') {
        cmp = (a.routeName || '').localeCompare(b.routeName || '')
      } else if (sortBy === 'busNumber') {
        cmp = (a.busNumber || '').localeCompare(b.busNumber || '')
      } else if (sortBy === 'speed') {
        cmp = (a.latestPing?.speedKmh ?? -1) - (b.latestPing?.speedKmh ?? -1)
      } else {
        cmp = (order[a.status] || 99) - (order[b.status] || 99)
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [routes, statusFilter, sortBy, sortDir])

  const routeNameById = useMemo(() => {
    const map = {}
    routes.forEach((r) => {
      map[r.routeId] = r.routeName
    })
    return map
  }, [routes])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Dashboard</h1>
          <p className="font-body text-body-sm text-light-on-surface-muted mt-1">
            {lastUpdatedAt ? `Last updated ${secondsAgo} s ago` : 'Live fleet overview'}
          </p>
        </div>
        <div className="flex items-center gap-3">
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
          <Button variant="secondary" onClick={fetchSnapshot}>
            Refresh now
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-body-sm text-error">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
          <p className="text-label-sm text-light-on-surface-muted">Running</p>
          <p className="mt-1 font-headline text-headline-lg text-success">{summary.running}</p>
        </div>
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
          <p className="text-label-sm text-light-on-surface-muted">Signal lost</p>
          <p className="mt-1 font-headline text-headline-lg text-warning">{summary.signalLost}</p>
        </div>
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
          <p className="text-label-sm text-light-on-surface-muted">Not started late</p>
          <p className="mt-1 font-headline text-headline-lg text-error">{summary.notStartedLate}</p>
        </div>
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
          <p className="text-label-sm text-light-on-surface-muted">Not running today</p>
          <p className="mt-1 font-headline text-headline-lg text-light-on-surface">{summary.notRunningToday}</p>
        </div>
        <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
          <p className="text-label-sm text-light-on-surface-muted">Open alerts</p>
          <p className="mt-1 font-headline text-headline-lg text-error">{summary.openAlerts}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="h-[360px] rounded-xl border border-light-outline-variant bg-light-surface-card flex items-center justify-center text-body-sm text-light-on-surface-muted">
                  Loading map...
                </div>
              }
            >
              <LiveFleetMap
                routes={routes}
                selectedRouteId={selectedRouteId}
                onSelectRoute={setSelectedRouteId}
              />
            </Suspense>
          </ErrorBoundary>
        </div>

        <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-3">
          <h2 className="font-headline text-headline-sm text-light-on-surface">
            Unresolved alerts ({alerts.length})
          </h2>
          {alerts.length === 0 ? (
            <p className="text-body-sm text-light-on-surface-muted">No unresolved alerts.</p>
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-light-outline-variant p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-body-sm font-medium text-light-on-surface">
                      {ALERT_TYPE_LABELS[alert.alertType] || alert.alertType}
                    </p>
                    <p className="text-label-sm text-light-on-surface-muted">
                      {routeNameById[alert.routeId] || `Route #${alert.routeId}`} · {alert.tripType || '—'}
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

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="font-headline text-headline-sm text-light-on-surface">Fleet status</h2>
          <div className="flex flex-wrap gap-2">
            {['ALL', 'RUNNING', 'SIGNAL_LOST', 'NOT_STARTED_LATE', 'SCHEDULED', 'NOT_RUNNING_TODAY'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-label-sm font-medium border transition ${
                  statusFilter === st
                    ? 'bg-primary text-white border-primary'
                    : 'bg-light-surface-card text-light-on-surface-muted border-light-outline-variant hover:text-light-on-surface'
                }`}
              >
                {st === 'ALL' ? 'All' : STATUS_META[st]?.label || st}
              </button>
            ))}
          </div>
        </div>

        {loading && routes.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted py-6 text-center">Loading fleet status...</p>
        ) : filteredAndSortedRoutes.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted py-6 text-center">No active routes match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant text-label-sm text-light-on-surface-muted">
                  <th className="py-2 pr-4">
                    <button type="button" onClick={() => toggleSort('routeName')}>Route</button>
                  </th>
                  <th className="py-2 pr-4">
                    <button type="button" onClick={() => toggleSort('busNumber')}>Bus</button>
                  </th>
                  <th className="py-2 pr-4">Driver</th>
                  <th className="py-2 pr-4">
                    <button type="button" onClick={() => toggleSort('status')}>Status</button>
                  </th>
                  <th className="py-2 pr-4">
                    <button type="button" onClick={() => toggleSort('speed')}>Speed</button>
                  </th>
                  <th className="py-2">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-body-sm">
                {filteredAndSortedRoutes.map((item) => {
                  const meta = STATUS_META[item.status] || STATUS_META.SCHEDULED
                  const isSelected = String(item.routeId) === String(selectedRouteId)
                  return (
                    <tr
                      key={item.routeId}
                      data-testid={`fleet-row-${item.routeId}`}
                      onClick={() => setSelectedRouteId(item.routeId)}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-primary/10' : 'hover:bg-light-surface-container/40'
                      }`}
                    >
                      <td className="py-3 pr-4 font-medium text-light-on-surface">{item.routeName}</td>
                      <td className="py-3 pr-4 text-light-on-surface-muted">{item.busNumber || '—'}</td>
                      <td className="py-3 pr-4 text-light-on-surface-muted">{item.activeTrip?.driverName || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-label-sm font-medium border ${meta.chipClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-light-on-surface-muted">
                        {item.latestPing?.speedKmh != null ? `${Math.round(item.latestPing.speedKmh)} km/h` : '—'}
                      </td>
                      <td className="py-3 text-light-on-surface-muted">
                        {item.latestPing ? `last seen ${item.latestPing.ageSeconds} s ago` : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
