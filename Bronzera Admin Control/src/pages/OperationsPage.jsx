import { useCallback, useEffect, useState } from 'react'
import {
  createAnnouncement,
  createBus,
  createDriver,
  createRoute,
  deleteAnnouncement,
  getRouteStops,
  listActiveTrips,
  listAlerts,
  listAnnouncements,
  listBugReports,
  listBuses,
  listColleges,
  listDrivers,
  listRequests,
  listRoutes,
  listSchedules,
  listStudents,
  listTrips,
  replaceRouteStops,
  resetDriverPassword,
  resetStudent,
  resolveAlert,
  saveSchedule,
  setBusActive,
  setDriverActive,
  setStudentActive,
  uploadStudentsCsv,
} from '../services/api'

const TABS = [
  { id: 'live', label: 'Live Fleet' },
  { id: 'buses', label: 'Buses' },
  { id: 'drivers', label: 'Drivers' },
  { id: 'students', label: 'Students' },
  { id: 'routes', label: 'Routes' },
  { id: 'dates', label: 'Run Dates' },
  { id: 'requests', label: 'Requests & Alerts' },
  { id: 'trips', label: 'Trip Log' },
  { id: 'announcements', label: 'Announcements' },
  { id: 'bugs', label: 'Bug Reports' },
]

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

export default function OperationsPage() {
  const [colleges, setColleges] = useState([])
  const [collegeId, setCollegeId] = useState('')
  const [tab, setTab] = useState('live')
  const [items, setItems] = useState([])
  const [alerts, setAlerts] = useState([])
  const [buses, setBuses] = useState([])
  const [search, setSearch] = useState('')
  const [dateStr, setDateStr] = useState(todayIso)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Inline create/edit state
  const [busNumber, setBusNumber] = useState('')
  const [driverForm, setDriverForm] = useState({ name: '', loginId: '', password: '' })
  const [routeForm, setRouteForm] = useState({ name: '', busId: '' })
  const [newsForm, setNewsForm] = useState({ titleEn: '', bodyEn: '' })

  // Route stops editor (copy-as-reverse, paste stops, duplicate route)
  const [selectedRoute, setSelectedRoute] = useState(null)
  const [tripType, setTripType] = useState('MORNING')
  const [stops, setStops] = useState([])
  const [clipboardStops, setClipboardStops] = useState(null)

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

  const loadTab = useCallback(async () => {
    if (!collegeId && tab !== 'bugs') return
    setError('')
    try {
      if (tab === 'live') {
        const [active, openAlerts] = await Promise.all([
          listActiveTrips(collegeId),
          listAlerts(collegeId),
        ])
        setItems(Array.isArray(active) ? active : [])
        setAlerts(Array.isArray(openAlerts) ? openAlerts : [])
      } else if (tab === 'buses') {
        const list = await listBuses(collegeId)
        setItems(Array.isArray(list) ? list : [])
        setBuses(Array.isArray(list) ? list : [])
      } else if (tab === 'drivers') {
        const res = await listDrivers(collegeId)
        setItems(Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [])
      } else if (tab === 'students') {
        const res = await listStudents(collegeId, search)
        setItems(Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [])
      } else if (tab === 'routes') {
        const [routeList, busList] = await Promise.all([
          listRoutes(collegeId),
          listBuses(collegeId),
        ])
        setItems(Array.isArray(routeList) ? routeList : [])
        setBuses(Array.isArray(busList) ? busList : [])
      } else if (tab === 'dates') {
        const list = await listSchedules(collegeId, dateStr)
        setItems(Array.isArray(list) ? list : [])
      } else if (tab === 'requests') {
        const [reqs, openAlerts] = await Promise.all([
          listRequests(collegeId),
          listAlerts(collegeId),
        ])
        setItems(Array.isArray(reqs) ? reqs : [])
        setAlerts(Array.isArray(openAlerts) ? openAlerts : [])
      } else if (tab === 'trips') {
        const res = await listTrips(collegeId)
        setItems(Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [])
      } else if (tab === 'announcements') {
        const res = await listAnnouncements(collegeId)
        setItems(Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [])
      } else if (tab === 'bugs') {
        const res = await listBugReports()
        setItems(Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [])
      }
    } catch (err) {
      setError(err?.message || 'Failed to load data.')
    }
  }, [collegeId, dateStr, search, tab])

  useEffect(() => {
    const timer = setTimeout(() => { void loadTab() }, 0)
    if (tab !== 'live') return () => clearTimeout(timer)
    const interval = setInterval(() => { void loadTab() }, 10000)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
    }
  }, [loadTab, tab])

  async function openRouteEditor(route, type = tripType) {
    setSelectedRoute(route)
    setTripType(type)
    setError('')
    try {
      const data = await getRouteStops(route.id, type)
      setStops(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err?.message || 'Could not load route stops.')
    }
  }

  async function handleDuplicateRoute(route) {
    setError('')
    setNotice('')
    try {
      const created = await createRoute({
        name: `${route.name} (Copy)`,
        busId: route.busId,
      })
      const existingStops = await getRouteStops(route.id, 'MORNING')
      if (Array.isArray(existingStops) && existingStops.length >= 2) {
        const payload = existingStops.map((s, idx) => ({
          stopId: s.stopId ?? s.id,
          sequenceOrder: idx + 1,
          morningTime: s.morningTime,
          eveningTime: s.eveningTime,
        }))
        await replaceRouteStops(created.id, 'MORNING', payload)
      }
      setNotice(`Duplicated route as "${created.name}".`)
      void loadTab()
    } catch (err) {
      setError(err?.message || 'Could not duplicate route.')
    }
  }

  function handleCopyAsReverse() {
    const reversed = [...stops].reverse().map((s, idx) => ({
      stopId: s.stopId ?? s.id,
      name: s.stopName ?? s.name ?? `Stop #${s.stopId ?? s.id}`,
      sequenceOrder: idx + 1,
      morningTime: s.morningTime,
      eveningTime: s.eveningTime,
    }))
    setClipboardStops(reversed)
    setNotice(`Copied ${reversed.length} stops in reverse order. Open a route/trip type and click Paste Stops.`)
  }

  async function handlePasteStops() {
    if (!selectedRoute || !clipboardStops || clipboardStops.length < 2) {
      setError('Copy at least 2 stops first.')
      return
    }
    setError('')
    try {
      const payload = clipboardStops.map((s, idx) => ({
        stopId: s.stopId,
        sequenceOrder: idx + 1,
        morningTime: s.morningTime || '08:00:00',
        eveningTime: s.eveningTime || '17:00:00',
      }))
      await replaceRouteStops(selectedRoute.id, tripType, payload)
      setStops(clipboardStops)
      setNotice(`Pasted ${payload.length} stops into ${selectedRoute.name} (${tripType}).`)
    } catch (err) {
      setError(err?.message || 'Could not paste stops.')
    }
  }

  async function handleCsvUpload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      await uploadStudentsCsv(collegeId, file)
      setNotice(`Uploaded ${file.name} successfully.`)
      void loadTab()
    } catch (err) {
      setError(err?.message || 'CSV upload failed.')
    }
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Cross-College Operations</h2>
          <p className="text-sm text-slate-500">Full operational controls scoped by college.</p>
        </div>
        <select
          value={collegeId}
          onChange={(e) => { setCollegeId(e.target.value); setSelectedRoute(null) }}
          className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm bg-[#11171D]"
        >
          {colleges.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id); setError(''); setNotice(''); setSelectedRoute(null) }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${tab === t.id ? 'bg-[#22C55E] text-white' : 'bg-[#11171D] border border-[#222D37] text-slate-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 border border-red-500/40 text-sm">{error}</div> : null}
      {notice ? <div role="status" className="p-3 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm">{notice}</div> : null}

      {tab === 'live' ? (
        <div className="space-y-4">
          <p className="text-xs text-slate-500">Auto-refreshes every 10 seconds · {items.length} active trip(s) · {alerts.length} open alert(s)</p>
          {alerts.length > 0 ? (
            <div className="bg-[#11171D] border border-red-500/40 rounded-xl p-4 space-y-2">
              <h3 className="font-semibold text-red-700 text-sm">Unresolved Alerts</h3>
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm py-1.5 border-t border-red-100">
                  <span>{a.alertType} · Route #{a.routeId} · {a.tripType} · {a.requestCount} request(s)</span>
                  <button
                    type="button"
                    onClick={async () => { await resolveAlert(a.id); void loadTab() }}
                    className="px-2.5 py-1 rounded bg-[#0D1318] text-white text-xs"
                  >
                    Resolve
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <h3 className="font-semibold text-white text-sm mb-2">Running Trips</h3>
            {items.length === 0 ? <p className="text-sm text-slate-500">No buses currently running.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {items.map((t) => (
                  <li key={t.id} className="py-2 flex items-center justify-between">
                    <span className="font-medium">{t.routeName ?? `Route #${t.routeId}`} ({t.busNumber ?? 'Bus'})</span>
                    <span className="text-xs text-slate-500">
                      {t.tripType} · {t.lastLat != null ? `${Number(t.lastLat).toFixed(4)}, ${Number(t.lastLon).toFixed(4)}` : 'No GPS yet'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'buses' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!busNumber.trim()) return
              try {
                await createBus({ collegeId: Number(collegeId), busNumber: busNumber.trim(), capacity: 50 })
                setBusNumber('')
                setNotice('Bus created.')
                void loadTab()
              } catch (err) {
                setError(err?.message || 'Could not create bus.')
              }
            }}
            className="flex flex-wrap gap-2 bg-[#11171D] border border-[#222D37] rounded-xl p-4"
          >
            <input value={busNumber} onChange={(e) => setBusNumber(e.target.value)} placeholder="TN-01-AB-1234" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-medium">Add Bus</button>
          </form>
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((bus) => (
                <li key={bus.id} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium">{bus.busNumber} <span className="text-slate-400 text-xs">(#{bus.id})</span></span>
                  <button
                    type="button"
                    onClick={async () => { await setBusActive(bus.id, !bus.active); void loadTab() }}
                    className="px-2.5 py-1 rounded border border-[#2A3744] text-xs"
                  >
                    {bus.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === 'drivers' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!driverForm.name.trim() || !driverForm.loginId.trim() || driverForm.password.length < 8) {
                setError('Enter name, login ID, and an 8+ char password.')
                return
              }
              try {
                await createDriver({ ...driverForm, collegeId: Number(collegeId) })
                setDriverForm({ name: '', loginId: '', password: '' })
                setNotice('Driver created.')
                void loadTab()
              } catch (err) {
                setError(err?.message || 'Could not create driver.')
              }
            }}
            className="flex flex-wrap gap-2 bg-[#11171D] border border-[#222D37] rounded-xl p-4"
          >
            <input value={driverForm.name} onChange={(e) => setDriverForm((f) => ({ ...f, name: e.target.value }))} placeholder="Name" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <input value={driverForm.loginId} onChange={(e) => setDriverForm((f) => ({ ...f, loginId: e.target.value }))} placeholder="Login ID" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <input type="password" value={driverForm.password} onChange={(e) => setDriverForm((f) => ({ ...f, password: e.target.value }))} placeholder="Password (8+)" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-medium">Add Driver</button>
          </form>
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((d) => (
                <li key={d.id} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium">{d.name} <span className="text-slate-500 text-xs">({d.loginId})</span></span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const pw = window.prompt(`New password for ${d.name} (min 8 chars):`)
                        if (pw && pw.length >= 8) { await resetDriverPassword(d.id, pw); setNotice('Driver password reset.') }
                      }}
                      className="px-2.5 py-1 rounded border border-[#2A3744] text-xs"
                    >
                      Reset PW
                    </button>
                    <button
                      type="button"
                      onClick={async () => { await setDriverActive(d.id, !d.active); void loadTab() }}
                      className="px-2.5 py-1 rounded border border-[#2A3744] text-xs"
                    >
                      {d.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === 'students' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search students by reg no or name…"
              className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm w-72 bg-[#11171D]"
            />
            <label className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-medium cursor-pointer">
              Upload CSV
              <input type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
            </label>
          </div>
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((s) => (
                <li key={s.id} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium">{s.name} <span className="text-slate-500 text-xs">{s.regNo}</span></span>
                  <div className="flex gap-2">
                    <button type="button" onClick={async () => { await resetStudent(s.id); setNotice(`Reset ${s.name}.`) }} className="px-2.5 py-1 rounded border border-[#2A3744] text-xs">Reset</button>
                    <button type="button" onClick={async () => { await setStudentActive(s.id, !s.active); void loadTab() }} className="px-2.5 py-1 rounded border border-[#2A3744] text-xs">
                      {s.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {tab === 'routes' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!routeForm.name.trim() || !routeForm.busId) { setError('Enter route name and select a bus.'); return }
              try {
                await createRoute({ name: routeForm.name.trim(), busId: Number(routeForm.busId) })
                setRouteForm({ name: '', busId: '' })
                setNotice('Route created.')
                void loadTab()
              } catch (err) {
                setError(err?.message || 'Could not create route.')
              }
            }}
            className="flex flex-wrap gap-2 bg-[#11171D] border border-[#222D37] rounded-xl p-4"
          >
            <input value={routeForm.name} onChange={(e) => setRouteForm((f) => ({ ...f, name: e.target.value }))} placeholder="Route name" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <select value={routeForm.busId} onChange={(e) => setRouteForm((f) => ({ ...f, busId: e.target.value }))} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm bg-[#11171D]">
              <option value="">Select bus…</option>
              {buses.map((b) => <option key={b.id} value={b.id}>{b.busNumber}</option>)}
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-medium">Add Route</button>
          </form>

          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((r) => (
                <li key={r.id} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium">{r.name} <span className="text-slate-500 text-xs">({r.busNumber ?? `Bus #${r.busId}`})</span></span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void openRouteEditor(r, 'MORNING')} className="px-2.5 py-1 rounded border border-[#2A3744] text-xs">Edit Stops</button>
                    <button type="button" onClick={() => void handleDuplicateRoute(r)} className="px-2.5 py-1 rounded border border-[#2A3744] text-xs">Duplicate</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {selectedRoute ? (
            <div className="bg-[#11171D] border border-[#22C55E]/40 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-white">Stops: {selectedRoute.name}</h3>
                <div className="flex gap-2">
                  <button type="button" onClick={() => void openRouteEditor(selectedRoute, 'MORNING')} className={`px-2.5 py-1 rounded text-xs ${tripType === 'MORNING' ? 'bg-[#0D1318] text-white' : 'border border-[#2A3744]'}`}>Morning</button>
                  <button type="button" onClick={() => void openRouteEditor(selectedRoute, 'EVENING')} className={`px-2.5 py-1 rounded text-xs ${tripType === 'EVENING' ? 'bg-[#0D1318] text-white' : 'border border-[#2A3744]'}`}>Evening</button>
                  <button type="button" onClick={handleCopyAsReverse} className="px-2.5 py-1 rounded border border-[#2A3744] text-xs">Copy as Reverse</button>
                  <button type="button" onClick={() => void handlePasteStops()} disabled={!clipboardStops} className="px-2.5 py-1 rounded bg-[#22C55E] text-white text-xs disabled:opacity-40">
                    Paste Stops {clipboardStops ? `(${clipboardStops.length})` : ''}
                  </button>
                </div>
              </div>
              {stops.length === 0 ? <p className="text-sm text-slate-500">No stops configured for {tripType}.</p> : (
                <ol className="list-decimal list-inside text-sm space-y-1">
                  {stops.map((s, idx) => (
                    <li key={s.stopId ?? s.id ?? idx}>{s.stopName ?? s.name ?? `Stop #${s.stopId ?? s.id}`}</li>
                  ))}
                </ol>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'dates' ? (
        <div className="space-y-4">
          <input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm bg-[#11171D]" />
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            {items.length === 0 ? <p className="text-sm text-slate-500">No schedules for {dateStr}.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {items.map((s) => (
                  <li key={s.id} className="py-2 flex items-center justify-between gap-4">
                    <span className="font-medium">{s.routeName ?? `Route #${s.routeId}`}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await saveSchedule({
                          routeId: s.routeId,
                          runDate: s.runDate,
                          running: !s.running,
                          morningStart: s.morningStart,
                          morningEnd: s.morningEnd,
                          eveningStart: s.eveningStart,
                          eveningEnd: s.eveningEnd,
                        })
                        void loadTab()
                      }}
                      className={`px-2.5 py-1 rounded text-xs font-medium ${s.running ? 'bg-emerald-600 text-white' : 'border border-[#2A3744] text-slate-300'}`}
                    >
                      {s.running ? 'Running' : 'Not Running'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'announcements' ? (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!newsForm.titleEn.trim() || !newsForm.bodyEn.trim()) return
              try {
                await createAnnouncement({ collegeId: Number(collegeId), titleEn: newsForm.titleEn.trim(), bodyEn: newsForm.bodyEn.trim() })
                setNewsForm({ titleEn: '', bodyEn: '' })
                setNotice('Announcement published.')
                void loadTab()
              } catch (err) {
                setError(err?.message || 'Could not post announcement.')
              }
            }}
            className="flex flex-col gap-2 bg-[#11171D] border border-[#222D37] rounded-xl p-4"
          >
            <input value={newsForm.titleEn} onChange={(e) => setNewsForm((f) => ({ ...f, titleEn: e.target.value }))} placeholder="Title (English)" className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <textarea value={newsForm.bodyEn} onChange={(e) => setNewsForm((f) => ({ ...f, bodyEn: e.target.value }))} placeholder="Message" rows={2} className="px-3 py-2 border border-[#2A3744] rounded-lg text-sm" />
            <button type="submit" className="self-start px-4 py-2 rounded-lg bg-[#22C55E] text-white text-sm font-medium">Publish</button>
          </form>
          <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4">
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((a) => (
                <li key={a.id} className="py-2 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium">{a.titleEn ?? a.title}</p>
                    <p className="text-xs text-slate-500">{a.bodyEn ?? a.body}</p>
                  </div>
                  <button type="button" onClick={async () => { await deleteAnnouncement(a.id); void loadTab() }} className="px-2.5 py-1 rounded border border-red-500/40 text-red-700 text-xs">Delete</button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      {['requests', 'trips', 'bugs'].includes(tab) ? (
        <div className="bg-[#11171D] border border-[#222D37] rounded-xl p-4 overflow-x-auto">
          {tab === 'requests' && alerts.length > 0 ? (
            <div className="mb-4 pb-3 border-b border-red-100 space-y-2">
              <h3 className="text-sm font-semibold text-red-700">Open Alerts</h3>
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between text-sm">
                  <span>{a.alertType} · Route #{a.routeId} · {a.requestCount} reqs</span>
                  <button type="button" onClick={async () => { await resolveAlert(a.id); void loadTab() }} className="px-2.5 py-1 rounded bg-[#0D1318] text-white text-xs">Resolve</button>
                </div>
              ))}
            </div>
          ) : null}
          {items.length === 0 ? (
            <p className="text-sm text-slate-500">No records for this view.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {items.map((item, idx) => (
                <li key={item.id ?? item.tripId ?? idx} className="py-2 flex items-center justify-between gap-4">
                  <span className="font-medium text-white">
                    {item.studentName || item.routeName || item.title || item.description || item.message || `Item #${item.id ?? idx + 1}`}
                  </span>
                  <span className="text-slate-500 text-xs">
                    {item.regNo || item.status || item.tripType || item.category || ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}
