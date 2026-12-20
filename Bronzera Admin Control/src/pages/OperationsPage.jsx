import { useEffect, useState } from 'react'
import {
  listAnnouncements,
  listBugReports,
  listBuses,
  listColleges,
  listDrivers,
  listRequests,
  listRoutes,
  listStudents,
  listTrips,
} from '../services/api'

const TABS = [
  { id: 'buses', label: 'Buses' },
  { id: 'drivers', label: 'Drivers' },
  { id: 'students', label: 'Students' },
  { id: 'routes', label: 'Routes' },
  { id: 'trips', label: 'Trip Log' },
  { id: 'requests', label: 'Requests' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'bugs', label: 'Bug Reports' },
]

export default function OperationsPage() {
  const [colleges, setColleges] = useState([])
  const [collegeId, setCollegeId] = useState('')
  const [tab, setTab] = useState('buses')
  const [items, setItems] = useState([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    listColleges().then((res) => {
      if (cancelled) return
      const list = Array.isArray(res) ? res : []
      setColleges(list)
      if (list.length > 0) setCollegeId((prev) => prev || String(list[0].id))
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!collegeId && tab !== 'bugs') return
    let cancelled = false
    const loader = {
      buses: () => listBuses(collegeId),
      drivers: () => listDrivers(collegeId).then((r) => r?.content || []),
      students: () => listStudents(collegeId, search).then((r) => r?.content || []),
      routes: () => listRoutes(collegeId),
      trips: () => listTrips(collegeId).then((r) => r?.content || []),
      requests: () => listRequests(collegeId),
      announcements: () => listAnnouncements(collegeId).then((r) => r?.content || []),
      bugs: () => listBugReports().then((r) => r?.content || []),
    }[tab]
    loader()
      .then((res) => { if (!cancelled) setItems(Array.isArray(res) ? res : []) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Failed to load data.') })
    return () => { cancelled = true }
  }, [collegeId, search, tab])

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Cross-College Operations</h2>
          <p className="text-sm text-slate-500">Inspect college data using the shared backend endpoints.</p>
        </div>
        <select value={collegeId} onChange={(e) => setCollegeId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white">
          {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id); setError('') }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tab === t.id ? 'bg-teal-600 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'students' ? (
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search students by reg no or name…"
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-72 bg-white"
        />
      ) : null}

      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-200 text-sm">{error}</div> : null}

      <div className="bg-white border border-slate-200 rounded-xl p-4 overflow-x-auto">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">No records for this view.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {items.map((item, idx) => (
              <li key={item.id ?? item.tripId ?? idx} className="py-2 flex items-center justify-between gap-4">
                <span className="font-medium text-slate-900">
                  {item.busNumber || item.name || item.routeName || item.title || item.message || `Item #${item.id ?? idx + 1}`}
                </span>
                <span className="text-slate-500 text-xs">
                  {item.email || item.regNo || item.registrationNumber || item.status || (item.active === false ? 'Inactive' : item.active === true ? 'Active' : '')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
