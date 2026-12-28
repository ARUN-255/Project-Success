import { lazy, Suspense, useCallback, useEffect, useState } from 'react'

import ErrorBoundary from '../components/ErrorBoundary'

const LiveFleetMap = lazy(() => import('../components/LiveFleetMap'))
import {
  getOwnerDashboard,
  listActiveTrips,
  listAlerts,
  resolveAlert,
} from '../services/api'

export default function HomePage() {
  const [data, setData] = useState(null)
  const [collegeId, setCollegeId] = useState('')
  const [activeTrips, setActiveTrips] = useState([])
  const [alerts, setAlerts] = useState([])
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    getOwnerDashboard()
      .then((res) => { if (!cancelled) setData(res) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load dashboard.') })
    return () => { cancelled = true }
  }, [])

  const loadFleet = useCallback(async () => {
    const collegeIds = collegeId
      ? [Number(collegeId)]
      : (data?.colleges || []).map((c) => c.collegeId)
    if (collegeIds.length === 0) return

    try {
      const tripResults = await Promise.all(
        collegeIds.map((id) => listActiveTrips(id).catch(() => []))
      )
      const alertResults = await Promise.all(
        collegeIds.map((id) => listAlerts(id).catch(() => []))
      )
      setActiveTrips(tripResults.flat())
      setAlerts(alertResults.flat())
    } catch (err) {
      setError(err?.message || 'Failed to load live fleet.')
    }
  }, [collegeId, data])

  useEffect(() => {
    const timer = setTimeout(() => { void loadFleet() }, 0)
    const interval = setInterval(() => { void loadFleet() }, 10000)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
    }
  }, [loadFleet])

  const mapRoutes = activeTrips.map((t) => ({
    routeId: t.routeId ?? t.id,
    routeName: t.routeName ?? `Route #${t.routeId ?? t.id}`,
    busNumber: t.busNumber ?? null,
    status: t.status || 'RUNNING',
    latestPing:
      t.lastLat != null && t.lastLon != null
        ? { lat: t.lastLat, lon: t.lastLon }
        : null,
  }))

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">System Dashboard</h2>
          <p className="text-sm text-slate-500">Live fleet map (10s polling) and aggregates across colleges.</p>
        </div>
        <select
          aria-label="Filter live fleet by college"
          value={collegeId}
          onChange={(e) => { setCollegeId(e.target.value); setSelectedRouteId(null) }}
          className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm bg-[#11171D]"
        >
          <option value="">All colleges</option>
          {(data?.colleges || []).map((c) => (
            <option key={c.collegeId} value={c.collegeId}>{c.name}</option>
          ))}
        </select>
      </div>

      {error ? (
        <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div>
      ) : null}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Live Fleet Map ({activeTrips.length} running · {alerts.length} open alert{alerts.length === 1 ? '' : 's'})
          </h3>
        </div>
        <ErrorBoundary>
          <Suspense
            fallback={
              <div className="h-[360px] rounded-xl border border-[#222D37] bg-[#11171D] flex items-center justify-center text-sm text-slate-500">
                Loading map...
              </div>
            }
          >
            <LiveFleetMap
              routes={mapRoutes}
              selectedRouteId={selectedRouteId}
              onSelectRoute={setSelectedRouteId}
            />
          </Suspense>
        </ErrorBoundary>
        {alerts.length > 0 ? (
          <div className="bg-[#11171D] border border-red-500/40 rounded-xl p-4 space-y-2">
            <h4 className="text-sm font-semibold text-red-700">Unresolved Alerts</h4>
            {alerts.map((a) => (
              <div key={a.id} className="flex items-center justify-between text-sm py-1.5 border-t border-red-100">
                <span>{a.alertType} · Route #{a.routeId} · {a.tripType} · {a.requestCount} request(s)</span>
                <button
                  type="button"
                  onClick={async () => { await resolveAlert(a.id); void loadFleet() }}
                  className="px-2.5 py-1 rounded bg-[#0D1318] text-white text-xs"
                >
                  Resolve
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {!data ? (
        <p className="text-sm text-slate-500">Loading aggregates…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Colleges', value: `${data.activeColleges} / ${data.totalColleges}` },
              { label: 'Active Buses', value: data.totalActiveBuses },
              { label: 'Active Drivers', value: data.totalActiveDrivers },
              { label: 'Active Students', value: data.totalActiveStudents },
            ].map((card) => (
              <div key={card.label} className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="text-2xl font-bold text-white mt-1">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-[#11171D] border border-[#222D37] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#222D37] text-slate-500">
                  <th className="py-3 px-4">College</th>
                  <th className="py-3 px-4">Domain</th>
                  <th className="py-3 px-4">Timezone</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Buses</th>
                  <th className="py-3 px-4 text-right">Drivers</th>
                  <th className="py-3 px-4 text-right">Students</th>
                </tr>
              </thead>
              <tbody>
                {(data.colleges || []).map((c) => (
                  <tr key={c.collegeId} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-3 px-4 font-medium text-white">{c.name}</td>
                    <td className="py-3 px-4 text-slate-400">{c.emailDomain}</td>
                    <td className="py-3 px-4 text-slate-400">{c.timezone}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${c.active ? 'bg-[#22C55E]/15 text-[#4ADE80]' : 'bg-[#0D1318] text-slate-400'}`}>
                        {c.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">{c.activeBuses}</td>
                    <td className="py-3 px-4 text-right">{c.activeDrivers}</td>
                    <td className="py-3 px-4 text-right">{c.activeStudents}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
