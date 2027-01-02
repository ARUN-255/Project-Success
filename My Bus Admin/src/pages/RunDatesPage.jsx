import { useEffect, useMemo, useState } from 'react'
import Button from '../components/ui/Button'
import Input from '../components/ui/Input'
import TimePicker12h from '../components/ui/TimePicker12h'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { bulkDeleteSchedules, bulkSaveSchedules, getSchedules, listColleges, listRoutes } from '../services/api'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MAX_BULK_DAYS = 62

function toDateStr(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function trimTime(value) {
  if (!value || typeof value !== 'string') return ''
  return value.length >= 5 ? value.slice(0, 5) : value
}

function getMonthRange(year, month) {
  const first = new Date(year, month, 1)
  const last = new Date(year, month + 1, 0)
  return { first, last, from: toDateStr(first), to: toDateStr(last) }
}

function buildCalendarCells(year, month) {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < firstDay; i += 1) {
    cells.push(null)
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(new Date(year, month, d))
  }
  return cells
}

function formatMonthLabel(year, month) {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

export default function RunDatesPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const today = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }, [])

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(session?.collegeId ? String(session.collegeId) : '')

  const [routes, setRoutes] = useState([])
  const [loadingRoutes, setLoadingRoutes] = useState(!isOwnerWithoutCollege)
  const [routeSearch, setRouteSearch] = useState('')
  const [allRoutesMode, setAllRoutesMode] = useState(true)
  const [selectedRouteIds, setSelectedRouteIds] = useState([])

  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())

  // Map of YYYY-MM-DD -> { running: boolean, note: string, morningStart, morningEnd, eveningStart, eveningEnd }
  const [daysMap, setDaysMap] = useState({})
  const [selectedDateStr, setSelectedDateStr] = useState(toDateStr(today))
  const [dirtyDates, setDirtyDates] = useState(() => new Set())
  const [loadingSchedule, setLoadingSchedule] = useState(false)

  const [defaults, setDefaults] = useState({
    morningStart: '06:30',
    morningEnd: '09:30',
    eveningStart: '15:00',
    eveningEnd: '18:30',
  })

  const [copySourceRouteId, setCopySourceRouteId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const hasUnsavedChanges = dirtyDates.size > 0

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined
    const handleBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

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
      includeInactive: false,
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
    })
      .then((data) => {
        if (cancelled) return
        const activeRoutes = Array.isArray(data) ? data : []
        setRoutes(activeRoutes)
        setSelectedRouteIds((prev) => prev.filter((id) => activeRoutes.some((r) => String(r.id) === String(id))))
        setCopySourceRouteId((prev) => (prev || (activeRoutes[0] ? String(activeRoutes[0].id) : '')))
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load routes.')
      })
      .finally(() => {
        if (!cancelled) setLoadingRoutes(false)
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId])

  const previewRouteId = useMemo(() => {
    if (!allRoutesMode && selectedRouteIds.length === 1) {
      return selectedRouteIds[0]
    }
    if (allRoutesMode && routes.length > 0) {
      return String(routes[0].id)
    }
    return null
  }, [allRoutesMode, selectedRouteIds, routes])

  useEffect(() => {
    if (!previewRouteId || dirtyDates.size > 0) return undefined
    let cancelled = false
    const { from, to } = getMonthRange(viewYear, viewMonth)
    getSchedules({ routeId: previewRouteId, from, to })
      .then((items) => {
        if (cancelled) return
        const next = {}
        if (Array.isArray(items)) {
          for (const item of items) {
            const dateKey = item.date || item.runDate
            if (!dateKey) continue
            next[dateKey] = {
              running: Boolean(item.running),
              note: item.note || '',
              morningStart: trimTime(item.morningStart) || defaults.morningStart,
              morningEnd: trimTime(item.morningEnd) || defaults.morningEnd,
              eveningStart: trimTime(item.eveningStart) || defaults.eveningStart,
              eveningEnd: trimTime(item.eveningEnd) || defaults.eveningEnd,
            }
          }
        }
        setDaysMap((prev) => ({ ...next, ...prev }))
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load existing schedule.')
      })
      .finally(() => {
        if (!cancelled) setLoadingSchedule(false)
      })
    return () => {
      cancelled = true
    }
  }, [previewRouteId, viewYear, viewMonth, dirtyDates.size, defaults.eveningEnd, defaults.eveningStart, defaults.morningEnd, defaults.morningStart])

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase()
    if (!q) return routes
    return routes.filter(
      (r) =>
        r.name?.toLowerCase().includes(q) ||
        r.busNumber?.toLowerCase().includes(q)
    )
  }, [routes, routeSearch])

  const calendarCells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth])

  const targetRouteCount = allRoutesMode ? routes.length : selectedRouteIds.length
  const showOverwriteWarning = allRoutesMode ? routes.length > 1 : selectedRouteIds.length > 1

  const updateDay = (dateStr, updater) => {
    setDaysMap((prev) => {
      const current = prev[dateStr] || {
        running: false,
        note: '',
        ...defaults,
      }
      return {
        ...prev,
        [dateStr]: typeof updater === 'function' ? updater(current) : { ...current, ...updater },
      }
    })
    setDirtyDates((prev) => {
      const next = new Set(prev)
      next.add(dateStr)
      return next
    })
  }

  const handleDayClick = (dateStr) => {
    setSelectedDateStr(dateStr)
    const current = daysMap[dateStr]
    if (current && current.running) {
      setDaysMap((prev) => {
        const next = { ...prev }
        delete next[dateStr]
        return next
      })
      setDirtyDates((prev) => {
        const next = new Set(prev)
        next.add(dateStr)
        return next
      })
      return
    }
    updateDay(dateStr, {
      running: true,
      note: '',
      ...defaults,
    })
  }

  const handleNoteChange = (value) => {
    if (!selectedDateStr) return
    updateDay(selectedDateStr, (cur) => ({
      ...cur,
      running: false,
      note: value.slice(0, 100),
    }))
  }

  const handleSelectedTimeChange = (field, value) => {
    if (!selectedDateStr) return
    updateDay(selectedDateStr, (cur) => ({
      ...defaults,
      ...cur,
      running: true,
      note: '',
      [field]: value,
    }))
  }

  const handlePresetMonSat30 = () => {
    const nextMap = { ...daysMap }
    const nextDirty = new Set(dirtyDates)
    for (let i = 0; i < 30; i += 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i)
      const key = toDateStr(d)
      const isSunday = d.getDay() === 0
      nextMap[key] = {
        running: !isSunday,
        note: isSunday ? 'Sunday' : '',
        ...defaults,
      }
      nextDirty.add(key)
    }
    setDaysMap(nextMap)
    setDirtyDates(nextDirty)
    toast.info('Applied Mon–Sat preset for the next 30 days. Click Save schedule to apply.')
  }

  const handlePresetMarkSelectedOff = () => {
    if (!selectedDateStr) return
    updateDay(selectedDateStr, (cur) => ({
      ...cur,
      running: false,
      note: cur.note || 'Holiday',
    }))
    toast.info(`Marked ${selectedDateStr} as Off/Holiday.`)
  }

  const handleCopyFromRoute = async () => {
    if (!copySourceRouteId) return
    const { from, to } = getMonthRange(viewYear, viewMonth)
    setLoadingSchedule(true)
    setError(null)
    try {
      const items = await getSchedules({ routeId: copySourceRouteId, from, to })
      if (!Array.isArray(items) || items.length === 0) {
        toast.info('No saved schedule found for that route in this month.')
        return
      }
      const nextMap = { ...daysMap }
      const nextDirty = new Set(dirtyDates)
      for (const item of items) {
        const key = item.date || item.runDate
        if (!key) continue
        nextMap[key] = {
          running: Boolean(item.running),
          note: item.note || '',
          morningStart: trimTime(item.morningStart) || defaults.morningStart,
          morningEnd: trimTime(item.morningEnd) || defaults.morningEnd,
          eveningStart: trimTime(item.eveningStart) || defaults.eveningStart,
          eveningEnd: trimTime(item.eveningEnd) || defaults.eveningEnd,
        }
        nextDirty.add(key)
      }
      setDaysMap(nextMap)
      setDirtyDates(nextDirty)
      toast.success(`Copied ${items.length} days from selected route.`)
    } catch (err) {
      setError(err?.message || 'Failed to copy schedule.')
    } finally {
      setLoadingSchedule(false)
    }
  }

  const toggleRouteSelection = (routeId) => {
    const idStr = String(routeId)
    setSelectedRouteIds((prev) =>
      prev.includes(idStr) ? prev.filter((id) => id !== idStr) : [...prev, idStr]
    )
  }

  const changeMonth = (delta) => {
    const d = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(d.getFullYear())
    setViewMonth(d.getMonth())
  }

  const handleSave = async () => {
    setError(null)
    if (!allRoutesMode && selectedRouteIds.length === 0) {
      setError('Select at least one route, or choose All routes.')
      return
    }
    if (dirtyDates.size === 0) {
      toast.info('No unsaved changes to save.')
      return
    }
    if (dirtyDates.size > MAX_BULK_DAYS) {
      setError(`You can save at most ${MAX_BULK_DAYS} days at a time (${dirtyDates.size} changed).`)
      return
    }

    const sortedDates = Array.from(dirtyDates).sort()
    const upsertDays = []
    const deleteDates = []
    for (const dateStr of sortedDates) {
      const entry = daysMap[dateStr]
      if (!entry) {
        deleteDates.push(dateStr)
        continue
      }
      if (entry.running) {
        upsertDays.push({
          runDate: dateStr,
          morningStart: entry.morningStart || defaults.morningStart,
          morningEnd: entry.morningEnd || defaults.morningEnd,
          eveningStart: entry.eveningStart || defaults.eveningStart,
          eveningEnd: entry.eveningEnd || defaults.eveningEnd,
          running: true,
        })
      } else {
        upsertDays.push({
          runDate: dateStr,
          running: false,
          note: entry.note?.trim() ? entry.note.trim() : null,
        })
      }
    }

    const commonTarget = {
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
      routeIds: allRoutesMode ? null : selectedRouteIds,
    }

    setSaving(true)
    try {
      let saveResult = null
      let deleteResult = null
      if (upsertDays.length > 0) {
        saveResult = await bulkSaveSchedules({ ...commonTarget, days: upsertDays })
      }
      if (deleteDates.length > 0) {
        deleteResult = await bulkDeleteSchedules({ ...commonTarget, dates: deleteDates })
      }
      const rCount = saveResult?.routesWritten ?? deleteResult?.routesAffected ?? targetRouteCount
      const routeWord = rCount === 1 ? 'route' : 'routes'
      setDirtyDates(new Set())
      if (upsertDays.length > 0 && deleteDates.length > 0) {
        toast.success(`${rCount} ${routeWord}: ${upsertDays.length} saved, ${deleteDates.length} cleared to Unset.`)
      } else if (deleteDates.length > 0) {
        const dCount = deleteResult?.datesAffected ?? deleteDates.length
        toast.success(`${rCount} ${routeWord} × ${dCount} ${dCount === 1 ? 'day' : 'days'} cleared to Unset.`)
      } else {
        const dCount = saveResult?.daysWritten ?? upsertDays.length
        toast.success(`${rCount} ${routeWord} × ${dCount} ${dCount === 1 ? 'day' : 'days'} saved.`)
      }
    } catch (err) {
      setError(err?.message || 'Failed to save schedule.')
    } finally {
      setSaving(false)
    }
  }

  const selectedDayEntry = selectedDateStr ? daysMap[selectedDateStr] : null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Run dates</h1>
          <p className="font-body text-body-md text-light-on-surface-muted mt-1">
            Click any day to toggle Running or Off/Holiday, then save in bulk.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {hasUnsavedChanges ? (
            <span className="text-body-sm font-medium text-warning">
              {dirtyDates.size} unsaved {dirtyDates.size === 1 ? 'day' : 'days'}
            </span>
          ) : null}
          <Button onClick={handleSave} loading={saving} disabled={targetRouteCount === 0}>
            Save schedule
          </Button>
        </div>
      </div>

      {isOwnerWithoutCollege ? (
        <div className="flex items-center gap-3">
          <label htmlFor="rundates-college" className="text-body-sm font-medium text-light-on-surface">
            College
          </label>
          <select
            id="rundates-college"
            value={selectedCollegeId}
            onChange={(e) => {
              setSelectedCollegeId(e.target.value)
              setDaysMap({})
              setDirtyDates(new Set())
            }}
            className="rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 text-body-sm text-light-on-surface"
          >
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg border border-error/40 bg-error/10 px-4 py-3 text-body-sm text-error">
          {error}
        </div>
      ) : null}

      {showOverwriteWarning ? (
        <div role="status" className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-body-sm text-light-on-surface">
          Multiple routes selected ({targetRouteCount}). Saving will overwrite the changed days across all selected routes.
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-4">
          <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-3">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Routes</h2>
            <label className="flex items-center gap-2 text-body-sm text-light-on-surface cursor-pointer">
              <input
                type="checkbox"
                checked={allRoutesMode}
                onChange={(e) => setAllRoutesMode(e.target.checked)}
              />
              <span>All active routes ({routes.length})</span>
            </label>

            {!allRoutesMode ? (
              <div className="space-y-2">
                <Input
                  placeholder="Search routes or bus..."
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                />
                <div className="max-h-48 overflow-y-auto divide-y divide-light-outline-variant/50 border border-light-outline-variant rounded-lg">
                  {loadingRoutes ? (
                    <p className="p-3 text-body-sm text-light-on-surface-muted">Loading routes...</p>
                  ) : filteredRoutes.length === 0 ? (
                    <p className="p-3 text-body-sm text-light-on-surface-muted">No matching routes.</p>
                  ) : (
                    filteredRoutes.map((route) => {
                      const checked = selectedRouteIds.includes(String(route.id))
                      return (
                        <label
                          key={route.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-body-sm cursor-pointer hover:bg-light-surface-container/60"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRouteSelection(route.id)}
                            />
                            <span className="text-light-on-surface">{route.name}</span>
                          </span>
                          <span className="text-light-on-surface-muted">{route.busNumber}</span>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>
            ) : null}
          </section>

          <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-3">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Default windows</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-muted">Morning start</span>
                <TimePicker12h
                  ariaLabel="Morning start"
                  value={defaults.morningStart}
                  defaultPeriod="AM"
                  onChange={(nextVal) => setDefaults((d) => ({ ...d, morningStart: nextVal }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-muted">Morning end</span>
                <TimePicker12h
                  ariaLabel="Morning end"
                  value={defaults.morningEnd}
                  defaultPeriod="AM"
                  onChange={(nextVal) => setDefaults((d) => ({ ...d, morningEnd: nextVal }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-muted">Evening start</span>
                <TimePicker12h
                  ariaLabel="Evening start"
                  value={defaults.eveningStart}
                  defaultPeriod="PM"
                  onChange={(nextVal) => setDefaults((d) => ({ ...d, eveningStart: nextVal }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-body text-body-sm text-light-on-surface-muted">Evening end</span>
                <TimePicker12h
                  ariaLabel="Evening end"
                  value={defaults.eveningEnd}
                  defaultPeriod="PM"
                  onChange={(nextVal) => setDefaults((d) => ({ ...d, eveningEnd: nextVal }))}
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-3">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Quick presets</h2>
            <div className="flex flex-col gap-2">
              <Button variant="secondary" onClick={handlePresetMonSat30}>
                Mon–Sat for next 30 days (Sundays off)
              </Button>
              <Button variant="secondary" onClick={handlePresetMarkSelectedOff}>
                Mark selected day off
              </Button>
            </div>
            <div className="pt-2 border-t border-light-outline-variant/60 space-y-2">
              <label htmlFor="copy-route" className="block text-body-sm font-medium text-light-on-surface">
                Copy from another route
              </label>
              <div className="flex gap-2">
                <select
                  id="copy-route"
                  value={copySourceRouteId}
                  onChange={(e) => setCopySourceRouteId(e.target.value)}
                  className="flex-1 rounded-lg border border-light-outline-variant bg-light-surface-card px-2 py-2 text-body-sm text-light-on-surface"
                >
                  {routes.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
                <Button variant="secondary" onClick={handleCopyFromRoute} disabled={!copySourceRouteId}>
                  Copy
                </Button>
              </div>
            </div>
          </section>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <Button variant="secondary" onClick={() => changeMonth(-1)} aria-label="Previous month">
                Prev
              </Button>
              <div className="text-center">
                <h2 className="font-headline text-headline-sm text-light-on-surface">
                  {formatMonthLabel(viewYear, viewMonth)}
                </h2>
                {loadingSchedule ? (
                  <p className="text-label-sm text-light-on-surface-muted">Loading schedule...</p>
                ) : null}
              </div>
              <Button variant="secondary" onClick={() => changeMonth(1)} aria-label="Next month">
                Next
              </Button>
            </div>

            <div className="grid grid-cols-7 gap-2 text-center text-label-sm font-semibold text-light-on-surface-muted">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1">{day}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} />
                }
                const dateStr = toDateStr(cell)
                const entry = daysMap[dateStr]
                const isSelected = selectedDateStr === dateStr
                const isDirty = dirtyDates.has(dateStr)

                let tileClasses = 'bg-light-surface-container/40 border-light-outline-variant text-light-on-surface'
                let stateLabel = 'Unset'
                if (entry?.running) {
                  tileClasses = 'bg-success/15 border-success/50 text-light-on-surface'
                  stateLabel = 'Running'
                } else if (entry && !entry.running) {
                  tileClasses = 'bg-error/10 border-error/40 text-error'
                  stateLabel = entry.note || 'Off'
                }

                return (
                  <button
                    key={dateStr}
                    type="button"
                    data-testid={`day-${dateStr}`}
                    aria-label={`${dateStr}: ${stateLabel}`}
                    onClick={() => handleDayClick(dateStr)}
                    className={`min-h-[72px] rounded-lg border p-2 text-left transition ${tileClasses} ${
                      isSelected ? 'ring-2 ring-primary' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-body-sm font-semibold">{cell.getDate()}</span>
                      {isDirty ? <span className="h-2 w-2 rounded-full bg-primary" title="Unsaved change" /> : null}
                    </div>
                    <p className="mt-1 truncate text-label-sm">{stateLabel}</p>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 space-y-3">
            <h3 className="font-headline text-headline-sm text-light-on-surface">
              Selected day: {selectedDateStr}
            </h3>
            <p className="text-body-sm text-light-on-surface-muted">
              Status:{' '}
              <strong className="text-light-on-surface">
                {selectedDayEntry?.running ? 'Running' : selectedDayEntry ? 'Off / Holiday' : 'Unset'}
              </strong>
            </p>
            {selectedDayEntry?.running ? (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Morning start"
                  type="time"
                  value={(selectedDayEntry.morningStart || defaults.morningStart || '').slice(0, 5)}
                  onChange={(e) => handleSelectedTimeChange('morningStart', e.target.value)}
                />
                <Input
                  label="Morning end"
                  type="time"
                  value={(selectedDayEntry.morningEnd || defaults.morningEnd || '').slice(0, 5)}
                  onChange={(e) => handleSelectedTimeChange('morningEnd', e.target.value)}
                />
                <Input
                  label="Evening start"
                  type="time"
                  value={(selectedDayEntry.eveningStart || defaults.eveningStart || '').slice(0, 5)}
                  onChange={(e) => handleSelectedTimeChange('eveningStart', e.target.value)}
                />
                <Input
                  label="Evening end"
                  type="time"
                  value={(selectedDayEntry.eveningEnd || defaults.eveningEnd || '').slice(0, 5)}
                  onChange={(e) => handleSelectedTimeChange('eveningEnd', e.target.value)}
                />
              </div>
            ) : null}
            <Input
              label="Holiday name (optional, marks day as Off)"
              placeholder="e.g. Pongal Holiday"
              maxLength={100}
              value={selectedDayEntry?.running ? '' : (selectedDayEntry?.note || '')}
              onChange={(e) => handleNoteChange(e.target.value)}
            />
          </section>
        </div>
      </div>
    </div>
  )
}
