import { useEffect, useState } from 'react'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { exportTripsCsv, getTripHistory, listColleges, listRoutes } from '../services/api'

const PAGE_SIZE = 20

const ENDED_BY_LABELS = {
  DRIVER: 'Driver',
  AUTO: 'Auto: signal timeout',
  ADMIN: 'Admin',
}

function isoDaysAgo(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatDateTime(ts) {
  if (!ts) return '—'
  const date = new Date(ts)
  if (Number.isNaN(date.getTime())) return ts
  return date.toLocaleString()
}

export default function TripLogPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(session?.collegeId ? String(session.collegeId) : '')

  const [routes, setRoutes] = useState([])
  const [routeId, setRouteId] = useState('')
  const [from, setFrom] = useState(() => isoDaysAgo(6))
  const [to, setTo] = useState(() => isoDaysAgo(0))
  const [page, setPage] = useState(0)

  const [data, setData] = useState({ content: [], totalElements: 0, totalPages: 0 })
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)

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

  useEffect(() => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return undefined
    let cancelled = false
    listRoutes({
      includeInactive: true,
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
    })
      .then((items) => {
        if (cancelled) return
        setRoutes(Array.isArray(items) ? items : [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId])

  useEffect(() => {
    if (isOwnerWithoutCollege && !selectedCollegeId) return undefined
    let cancelled = false
    getTripHistory({
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
      routeId: routeId || undefined,
      from: from || undefined,
      to: to || undefined,
      page,
      size: PAGE_SIZE,
    })
      .then((res) => {
        if (cancelled) return
        setData({
          content: Array.isArray(res?.content) ? res.content : [],
          totalElements: res?.totalElements ?? 0,
          totalPages: res?.totalPages ?? 0,
        })
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load trip history.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, routeId, from, to, page])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Trip log</h1>
          <p className="font-body text-body-md text-light-on-surface-muted mt-1">
            Recent trips ordered newest first, with duration and end reason.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await exportTripsCsv({ collegeId: selectedCollegeId || undefined, routeId: routeId || undefined, from: from || undefined, to: to || undefined })
              toast.success('Exported trips-history.csv')
            } catch (err) {
              toast.error(err?.message || 'Failed to export trips CSV.')
            }
          }}
          className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface-card text-light-on-surface font-label text-label-md hover:bg-light-surface-container"
        >
          Export CSV
        </button>
      </div>

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          {isOwnerWithoutCollege ? (
            <div>
              <label htmlFor="triplog-college" className="block text-body-sm font-medium text-light-on-surface mb-1">
                College
              </label>
              <select
                id="triplog-college"
                value={selectedCollegeId}
                onChange={(e) => {
                  setSelectedCollegeId(e.target.value)
                  setRouteId('')
                  setPage(0)
                }}
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 text-body-sm text-light-on-surface"
              >
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="triplog-route" className="block text-body-sm font-medium text-light-on-surface mb-1">
              Route
            </label>
            <select
              id="triplog-route"
              value={routeId}
              onChange={(e) => {
                setRouteId(e.target.value)
                setPage(0)
              }}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 text-body-sm text-light-on-surface"
            >
              <option value="">All routes</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>

          <Input
            label="From"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              setPage(0)
            }}
          />
          <Input
            label="To"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setPage(0)
            }}
          />
        </div>
      </section>

      {error ? (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-body-sm text-error">
          {error}
        </div>
      ) : null}

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-4">
        {loading ? (
          <p className="text-body-sm text-light-on-surface-muted py-6 text-center">Loading trip log...</p>
        ) : data.content.length === 0 ? (
          <p className="text-body-sm text-light-on-surface-muted py-6 text-center">No trips found for the selected filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant text-label-sm text-light-on-surface-muted">
                  <th className="py-2 pr-4">Route</th>
                  <th className="py-2 pr-4">Bus</th>
                  <th className="py-2 pr-4">Driver</th>
                  <th className="py-2 pr-4">Trip</th>
                  <th className="py-2 pr-4">Started</th>
                  <th className="py-2 pr-4">Duration</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Ended by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant/60 text-body-sm">
                {data.content.map((trip) => (
                  <tr key={trip.tripId}>
                    <td className="py-3 pr-4 font-medium text-light-on-surface">{trip.routeName}</td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">{trip.busNumber || '—'}</td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">{trip.driverName || '—'}</td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">{trip.tripType}</td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">{formatDateTime(trip.startedAt)}</td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">
                      {trip.durationMinutes != null ? `${trip.durationMinutes} min` : '—'}
                    </td>
                    <td className="py-3 pr-4 text-light-on-surface-muted">{trip.status}</td>
                    <td className="py-3 text-light-on-surface">
                      {trip.endedBy ? ENDED_BY_LABELS[trip.endedBy] || trip.endedBy : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/60">
          <p className="text-label-sm text-light-on-surface-muted">
            {data.totalElements} {data.totalElements === 1 ? 'trip' : 'trips'} · Page {data.totalPages === 0 ? 0 : page + 1} of {data.totalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={page + 1 >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
