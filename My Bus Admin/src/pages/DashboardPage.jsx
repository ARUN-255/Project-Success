import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ErrorBoundary from '../components/ui/ErrorBoundary'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { getLiveDashboard, listAlerts, listColleges, resolveAlert } from '../services/api'

const LiveFleetMap = lazy(() => import('../components/LiveFleetMap'))

const POLL_BASE_MS = 10000
const POLL_MAX_MS = 60000

const STATUS_META = {
  RUNNING: { label: 'Running', chipClass: 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35' },
  SIGNAL_LOST: { label: 'Signal lost', chipClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  NOT_STARTED_LATE: { label: 'Not started late', chipClass: 'bg-red-500/15 text-red-300 border-red-500/35' },
  SCHEDULED: { label: 'Scheduled', chipClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  NOT_RUNNING_TODAY: { label: 'Not running today', chipClass: 'bg-slate-700/30 text-slate-400 border-slate-700' },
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

  const kpiCards = [
    {
      label: 'Running',
      value: summary.running,
      tag: 'LIVE',
      tagClass: 'bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/30',
      valueClass: 'text-[#4ADE80]',
    },
    {
      label: 'Signal lost',
      value: summary.signalLost,
      tag: 'WARN',
      tagClass: 'bg-red-500/15 text-red-300 border-red-500/30',
      valueClass: 'text-red-400',
    },
    {
      label: 'Not started late',
      value: summary.notStartedLate,
      tag: 'LATE',
      tagClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      valueClass: 'text-amber-300',
    },
    {
      label: 'Not running today',
      value: summary.notRunningToday,
      tag: 'IDLE',
      tagClass: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
      valueClass: 'text-white',
    },
    {
      label: 'Open alerts',
      value: summary.openAlerts,
      tag: 'ACK',
      tagClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      valueClass: 'text-amber-300',
    },
  ]

  return (
    <div className="space-y-6 text-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-bold text-white">Fleet operations console</h1>
          <p className="font-body text-sm text-slate-400 mt-1">
            {lastUpdatedAt
              ? `Real-time telemetry · ${routes.length} routes · Last updated ${secondsAgo} s ago`
              : 'Live fleet overview'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isOwnerWithoutCollege ? (
            <select
              aria-label="Select college"
              value={selectedCollegeId}
              onChange={(e) => setSelectedCollegeId(e.target.value)}
              className="rounded-lg border border-[#23303B] bg-[#131B22] px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-[#22C55E]"
            >
              {colleges.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          ) : null}
          <button
            type="button"
            onClick={fetchSnapshot}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#131B22] hover:bg-[#1A242D] border border-[#23303B] text-sm font-medium text-slate-200 transition"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">sync</span>
            Refresh now
          </button>
          <Link
            to="/announcements"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-sm font-semibold text-[#052010] shadow-[0_0_20px_rgba(34,197,94,0.2)] transition"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">campaign</span>
            Broadcast alert
          </Link>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/60 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#222D37] bg-[#11171D] p-4 flex flex-col justify-between gap-2 transition hover:border-[#2E3C49]"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-body text-xs font-medium text-slate-400">{kpi.label}</p>
              <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold tracking-wider ${kpi.tagClass}`}>
                {kpi.tag}
              </span>
            </div>
            <p className={`font-headline text-3xl font-bold leading-none ${kpi.valueClass}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-[#222D37] bg-[#11171D] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
              <h2 className="font-headline text-sm font-semibold text-white">Live fleet map</h2>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Running
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                Signal lost
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                Not started
              </span>
            </div>
          </div>

          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="h-[360px] rounded-xl border border-[#222D37] bg-[#0B1116] flex items-center justify-center text-sm text-slate-400">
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

        <section className="rounded-xl border border-[#222D37] bg-[#11171D] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-sm font-semibold text-white">
              Unresolved alerts ({alerts.length})
            </h2>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Active
            </span>
          </div>

          {alerts.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-[#222D37] p-6">
              <p className="text-sm text-slate-400">No unresolved alerts.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="rounded-lg border border-[#222D37] bg-[#0D1318] p-3 flex items-center justify-between gap-2 hover:border-[#2E3C49] transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {ALERT_TYPE_LABELS[alert.alertType] || alert.alertType}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {routeNameById[alert.routeId] || `Route #${alert.routeId}`} · {alert.tripType || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={resolvingId === alert.id}
                    onClick={() => handleResolveAlert(alert.id)}
                    className="px-2.5 py-1 rounded-md bg-[#162029] hover:bg-[#22C55E] hover:text-[#052010] border border-[#263440] text-[11px] font-semibold text-[#4ADE80] disabled:opacity-50 transition shrink-0"
                  >
                    {resolvingId === alert.id ? '...' : 'Resolve'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <Link
            to="/requests"
            className="mt-auto w-full text-center py-2 rounded-lg bg-[#131B22] hover:bg-[#1A242D] border border-[#222D37] text-xs font-medium text-slate-300 transition"
          >
            Open all alerts
          </Link>
        </section>
      </div>

      <section className="rounded-xl border border-[#222D37] bg-[#11171D] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="font-headline text-sm font-semibold text-white">Fleet status</h2>
          <div className="flex flex-wrap gap-2">
            {['ALL', 'RUNNING', 'SIGNAL_LOST', 'NOT_STARTED_LATE', 'SCHEDULED', 'NOT_RUNNING_TODAY'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  statusFilter === st
                    ? 'bg-[#22C55E] text-[#052010] border-[#22C55E]'
                    : 'bg-[#0D1318] text-slate-400 border-[#222D37] hover:text-white hover:border-[#30404E]'
                }`}
              >
                {st === 'ALL' ? 'All' : STATUS_META[st]?.label || st}
              </button>
            ))}
          </div>
        </div>

        {loading && routes.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">Loading fleet status...</p>
        ) : filteredAndSortedRoutes.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">No active routes match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1E2832] text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">
                    <button type="button" className="hover:text-white transition" onClick={() => toggleSort('routeName')}>Route</button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button type="button" className="hover:text-white transition" onClick={() => toggleSort('busNumber')}>Bus</button>
                  </th>
                  <th className="py-2.5 pr-4">Driver</th>
                  <th className="py-2.5 pr-4">
                    <button type="button" className="hover:text-white transition" onClick={() => toggleSort('status')}>Status</button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button type="button" className="hover:text-white transition" onClick={() => toggleSort('speed')}>Speed</button>
                  </th>
                  <th className="py-2.5">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A232C] text-sm">
                {filteredAndSortedRoutes.map((item) => {
                  const meta = STATUS_META[item.status] || STATUS_META.SCHEDULED
                  const isSelected = String(item.routeId) === String(selectedRouteId)
                  return (
                    <tr
                      key={item.routeId}
                      data-testid={`fleet-row-${item.routeId}`}
                      onClick={() => setSelectedRouteId(item.routeId)}
                      className={`cursor-pointer transition ${
                        isSelected ? 'bg-[#22C55E]/10' : 'hover:bg-[#151E26]'
                      }`}
                    >
                      <td className="py-3 pr-4 font-medium text-white">{item.routeName}</td>
                      <td className="py-3 pr-4 text-slate-300">{item.busNumber || '—'}</td>
                      <td className="py-3 pr-4 text-slate-400">{item.activeTrip?.driverName || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${meta.chipClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-slate-300">
                        {item.latestPing?.speedKmh != null ? `${Math.round(item.latestPing.speedKmh)} km/h` : '—'}
                      </td>
                      <td className="py-3 text-slate-400">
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
