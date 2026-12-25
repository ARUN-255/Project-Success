import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import DataTable from '../components/DataTable'

const RouteMap = lazy(() => import('../components/RouteMap'))
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import ErrorBoundary from '../components/ui/ErrorBoundary'
import TimePicker12h from '../components/ui/TimePicker12h'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import {
  createRoute,
  createStop,
  generateRoutePath,
  getRoutePath,
  getRouteStops,
  listBuses,
  listColleges,
  listCollegeStops,
  listRoutes,
  replaceRouteStops,
  updateRoute,
  updateStop,
} from '../services/api'
import { toHHMM, validateTripStops } from '../utils/routeValidation'
import { parseCoordPair, parsePastedStops } from '../utils/routePaste'

function normalizeStopsForEditor(rawStops, tripType) {
  return (Array.isArray(rawStops) ? rawStops : []).map((s) => ({
    stopId: s.stopId,
    stopName: s.stopName,
    latitude: Number(s.latitude),
    longitude: Number(s.longitude),
    time: toHHMM(tripType === 'MORNING' ? s.morningTime : s.eveningTime),
    typicalArrival: s.typicalArrival ? toHHMM(s.typicalArrival) : null,
    sampleCount: s.sampleCount ?? null,
    typicalDelayMinutes: s.typicalDelayMinutes ?? null,
  }))
}

const ROUTE_DRAFT_SESSION_KEY = 'mybus_route_editor_draft_v1'

function readRouteDraft() {
  try {
    const raw = window.sessionStorage.getItem(ROUTE_DRAFT_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !parsed.editingRoute) return null
    return parsed
  } catch {
    return null
  }
}

function clearRouteDraft() {
  try {
    window.sessionStorage.removeItem(ROUTE_DRAFT_SESSION_KEY)
  } catch {
    // Ignore storage access errors (e.g. restricted browser contexts)
  }
}

export default function RoutesPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(
    session?.collegeId ? String(session.collegeId) : ''
  )

  const [routes, setRoutes] = useState([])
  const [buses, setBuses] = useState([])
  const [collegeStops, setCollegeStops] = useState([])
  const [routeMetaMap, setRouteMetaMap] = useState({})
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [newRouteOpen, setNewRouteOpen] = useState(false)
  const [newRouteName, setNewRouteName] = useState('')
  const [newRouteBusId, setNewRouteBusId] = useState('')
  const [newRouteError, setNewRouteError] = useState('')
  const newRouteSubmitting = false

  // Editor state
  const [initialDraft] = useState(() => readRouteDraft())
  const [editingRoute, setEditingRoute] = useState(() => initialDraft?.editingRoute || null)
  const [confirmRoute, setConfirmRoute] = useState(null)
  const [activeTrip, setActiveTrip] = useState(() => initialDraft?.activeTrip || 'MORNING')
  const [editorStops, setEditorStops] = useState(() => initialDraft?.editorStops || { MORNING: [], EVENING: [] })
  const [editorPaths, setEditorPaths] = useState(() => initialDraft?.editorPaths || { MORNING: '', EVENING: '' })
  const [dirtyTrips, setDirtyTrips] = useState(() => initialDraft?.dirtyTrips || { MORNING: false, EVENING: false })
  const [editorLoading, setEditorLoading] = useState(false)
  const [savingTrip, setSavingTrip] = useState(false)
  const [generatingPath, setGeneratingPath] = useState(false)
  const [editorBannerError, setEditorBannerError] = useState('')
  const [justSavedTrip, setJustSavedTrip] = useState(false)
  const [dragIndex, setDragIndex] = useState(null)

  const [stopSearch, setStopSearch] = useState('')
  const [addStopModal, setAddStopModal] = useState(null) // { lat, lng }
  const [newStopName, setNewStopName] = useState('')
  const [renameStopTarget, setRenameStopTarget] = useState(null)
  const [renameStopValue, setRenameStopValue] = useState('')
  const [newStopCoords, setNewStopCoords] = useState('')
  const [copyReverseNotice, setCopyReverseNotice] = useState('')

  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')

  const [duplicateTarget, setDuplicateTarget] = useState(null)
  const [duplicateName, setDuplicateName] = useState('')
  const [duplicateBusId, setDuplicateBusId] = useState('')
  const [duplicateError, setDuplicateError] = useState('')
  const [duplicateSubmitting, setDuplicateSubmitting] = useState(false)

  const hasUnsavedChanges = dirtyTrips.MORNING || dirtyTrips.EVENING

  useEffect(() => {
    if (!editingRoute || (!hasUnsavedChanges && !editingRoute.isDraft)) {
      clearRouteDraft()
      return
    }
    try {
      window.sessionStorage.setItem(
        ROUTE_DRAFT_SESSION_KEY,
        JSON.stringify({
          editingRoute,
          activeTrip,
          editorStops,
          editorPaths,
          dirtyTrips,
        })
      )
    } catch {
      // Ignore storage quota / privacy errors
    }
  }, [editingRoute, activeTrip, editorStops, editorPaths, dirtyTrips, hasUnsavedChanges])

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
    const collegeArg = isOwnerWithoutCollege ? selectedCollegeId : undefined

    Promise.all([
      listRoutes({ includeInactive: true, collegeId: collegeArg }),
      listBuses({ includeInactive: true, collegeId: collegeArg }),
      listCollegeStops({ collegeId: collegeArg }),
    ])
      .then(async ([routesData, busesData, stopsData]) => {
        if (cancelled) return
        const rList = Array.isArray(routesData) ? routesData : []
        const bList = Array.isArray(busesData) ? busesData : []
        const sList = Array.isArray(stopsData) ? stopsData : []
        setRoutes(rList)
        setBuses(bList)
        setCollegeStops(sList)
        setError(null)

        const metaEntries = await Promise.all(
          rList.map(async (r) => {
            const [mStops, eStops, mPath, ePath] = await Promise.all([
              getRouteStops(r.id, 'MORNING').catch(() => []),
              getRouteStops(r.id, 'EVENING').catch(() => []),
              getRoutePath(r.id, 'MORNING').catch(() => null),
              getRoutePath(r.id, 'EVENING').catch(() => null),
            ])
            return [
              r.id,
              {
                morningCount: Array.isArray(mStops) ? mStops.length : 0,
                eveningCount: Array.isArray(eStops) ? eStops.length : 0,
                morningPathReady: Boolean(mPath?.polyline),
                eveningPathReady: Boolean(ePath?.polyline),
              },
            ]
          })
        )
        if (!cancelled) {
          setRouteMetaMap(Object.fromEntries(metaEntries))
        }
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load routes.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, reloadTick])

  const retryLoad = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadTick((n) => n + 1)
  }, [])

  const busById = useMemo(() => {
    const map = {}
    buses.forEach((b) => {
      map[b.id] = b
    })
    return map
  }, [buses])

  const handleToggleRouteActive = async (route) => {
    const nextActive = !route.active
    try {
      const updated = await updateRoute(route.id, { active: nextActive })
      setRoutes((prev) => prev.map((r) => (r.id === route.id ? updated : r)))
      toast.success(`Route ${updated.name} ${nextActive ? 'activated' : 'deactivated'}.`)
    } catch (err) {
      toast.error(err?.message || 'Could not update route status.')
    }
  }

  const openEditor = async (route) => {
    setEditingRoute(route)
    setActiveTrip('MORNING')
    setEditorBannerError('')
    setJustSavedTrip(false)
    setCopyReverseNotice('')
    setDirtyTrips({ MORNING: false, EVENING: false })
    setEditorLoading(true)
    try {
      const [mStops, eStops, mPath, ePath] = await Promise.all([
        getRouteStops(route.id, 'MORNING').catch(() => []),
        getRouteStops(route.id, 'EVENING').catch(() => []),
        getRoutePath(route.id, 'MORNING').catch(() => null),
        getRoutePath(route.id, 'EVENING').catch(() => null),
      ])
      setEditorStops({
        MORNING: normalizeStopsForEditor(mStops, 'MORNING'),
        EVENING: normalizeStopsForEditor(eStops, 'EVENING'),
      })
      setEditorPaths({
        MORNING: mPath?.polyline || '',
        EVENING: ePath?.polyline || '',
      })
    } finally {
      setEditorLoading(false)
    }
  }

  const handleBackToList = () => {
    if (hasUnsavedChanges && !window.confirm('You have unsaved changes. Leave the editor anyway?')) {
      return
    }
    clearRouteDraft()
    setEditingRoute(null)
    setDirtyTrips({ MORNING: false, EVENING: false })
    setEditorBannerError('')
    setCopyReverseNotice('')
    retryLoad()
  }

  const updateCurrentTripStops = (updater) => {
    setEditorStops((prev) => {
      const next = typeof updater === 'function' ? updater(prev[activeTrip]) : updater
      return { ...prev, [activeTrip]: next }
    })
    setDirtyTrips((prev) => ({ ...prev, [activeTrip]: true }))
    setJustSavedTrip(false)
    setEditorBannerError('')
  }

  const handleCopyOtherTripReversed = () => {
    const otherTrip = activeTrip === 'MORNING' ? 'EVENING' : 'MORNING'
    const otherStops = editorStops[otherTrip]
    if (!otherStops || otherStops.length === 0) {
      toast.error(`The ${otherTrip.toLowerCase()} trip has no stops to copy.`)
      return
    }
    const copied = [...otherStops].reverse().map((s) => ({ ...s, time: '' }))
    updateCurrentTripStops(copied)
    setCopyReverseNotice(
      `Copied ${copied.length} stops from ${otherTrip.toLowerCase()} trip in reverse order. Times were cleared — set new increasing times before saving.`
    )
    toast.success(`Copied from ${otherTrip.toLowerCase()} trip (reversed). Set times before saving.`)
  }

  const handleSaveTrip = async () => {
    if (!editingRoute) return
    const stops = editorStops[activeTrip]
    const validationErr = validateTripStops(stops)
    if (validationErr) {
      setEditorBannerError(validationErr)
      return
    }

    setSavingTrip(true)
    setEditorBannerError('')
    try {
      const resolvedStops = []
      const createdCollegeStops = []
      for (const s of stops) {
        if (s.isNew || !s.stopId) {
          const created = await createStop({
            collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
            name: s.stopName,
            latitude: s.latitude,
            longitude: s.longitude,
          })
          createdCollegeStops.push(created)
          resolvedStops.push({ stopId: created.id, time: s.time })
        } else {
          resolvedStops.push({ stopId: s.stopId, time: s.time })
        }
      }
      if (createdCollegeStops.length > 0) {
        setCollegeStops((prev) => [...prev, ...createdCollegeStops])
      }
      if (editingRoute.isDraft) {
        const fmt = (t) => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
        const orderedStops = activeTrip === 'EVENING' ? [...resolvedStops].reverse() : resolvedStops
        const lastIdx = orderedStops.length - 1
        const createdRoute = await createRoute({
          busId: Number(editingRoute.busId),
          name: editingRoute.name,
          stops: orderedStops.map((rs, idx) => ({
            stopId: Number(rs.stopId),
            morningTime: activeTrip === 'MORNING' ? rs.time : fmt(7 * 60 + 30 + idx * 10),
            eveningTime: activeTrip === 'EVENING' ? rs.time : fmt(16 * 60 + 30 + (lastIdx - idx) * 10),
          })),
        })
        setRoutes((prev) => [...prev, createdRoute])
        setEditingRoute(createdRoute)
        setDirtyTrips((prev) => ({ ...prev, [activeTrip]: false }))
        setCopyReverseNotice('')
        setJustSavedTrip(true)
        toast.success(`Route "${createdRoute.name}" created with ${resolvedStops.length} stop(s).`)
        return
      }
      const result = await replaceRouteStops(editingRoute.id, {
        tripType: activeTrip,
        stops: resolvedStops,
      })
      setEditorStops((prev) => ({
        ...prev,
        [activeTrip]: normalizeStopsForEditor(result?.stops || stops, activeTrip),
      }))
      setEditorPaths((prev) => ({ ...prev, [activeTrip]: '' }))
      setDirtyTrips((prev) => ({ ...prev, [activeTrip]: false }))
      setCopyReverseNotice('')
      setJustSavedTrip(true)

      const affected = Number(result?.affectedStudents || 0)
      if (affected > 0) {
        toast.warning?.(
          `Saved ${activeTrip.toLowerCase()} trip. ${affected} student${affected === 1 ? '' : 's'} had their route preference cleared because their stop was removed.`
        ) ||
          toast.success(
            `Saved ${activeTrip.toLowerCase()} trip. Warning: ${affected} student${affected === 1 ? '' : 's'} affected.`
          )
      } else {
        toast.success(`Saved ${activeTrip.toLowerCase()} trip stops.`)
      }
    } catch (err) {
      if (err?.status === 409) {
        const msg =
          err?.message ||
          'Cannot edit stops while a trip on this route is currently RUNNING. Wait for the trip to end.'
        setEditorBannerError(msg)
        toast.error(msg)
      } else {
        setEditorBannerError(err?.message || 'Failed to save trip stops.')
        toast.error(err?.message || 'Failed to save trip stops.')
      }
    } finally {
      setSavingTrip(false)
    }
  }

  const handleGeneratePath = async () => {
    if (!editingRoute) return
    if (editingRoute.isDraft || !editingRoute.id) {
      toast.error('Save this trip first, then click Generate road path.')
      return
    }
    setGeneratingPath(true)
    try {
      const res = await generateRoutePath(editingRoute.id, activeTrip)
      const list = Array.isArray(res) ? res : [res]
      const matched = list.find((p) => p?.tripType === activeTrip) || list[0]
      if (matched?.polyline) {
        setEditorPaths((prev) => ({ ...prev, [activeTrip]: matched.polyline }))
        toast.success(`Road path generated for ${activeTrip.toLowerCase()} trip.`)
      } else {
        toast.error('Path generation returned no polyline.')
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to generate road path.')
    } finally {
      setGeneratingPath(false)
    }
  }

  const handleAddExistingStop = (stop) => {
    const current = editorStops[activeTrip]
    if (current.some((s) => s.stopId === stop.id)) {
      toast.error(`"${stop.name}" is already on this trip.`)
      return
    }
    updateCurrentTripStops([
      ...current,
      {
        stopId: stop.id,
        stopName: stop.name,
        latitude: Number(stop.latitude),
        longitude: Number(stop.longitude),
        time: '',
      },
    ])
  }

  const handleCreateStopFromMap = async (event) => {
    event.preventDefault()
    if (!addStopModal || !newStopName.trim()) return
    const parsedCoords = parseCoordPair(newStopCoords)
    if (parsedCoords.error) {
      toast.error(parsedCoords.error)
      return
    }
    try {
      const created = await createStop({
        collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
        name: newStopName.trim(),
        latitude: parsedCoords.lat,
        longitude: parsedCoords.lng,
      })
      setCollegeStops((prev) => [...prev, created])
      handleAddExistingStop(created)
      setAddStopModal(null)
      setNewStopName('')
      setNewStopCoords('')
      toast.success(`Created stop "${created.name}".`)
    } catch (err) {
      toast.error(err?.message || 'Failed to create stop.')
    }
  }

  const pastePreviewRows = useMemo(() => parsePastedStops(pasteText), [pasteText])
  const pasteHasErrors = pastePreviewRows.some((r) => r.errors.length > 0)

  const handleApplyPastedStops = () => {
    if (pastePreviewRows.length === 0 || pasteHasErrors) return
    const staged = pastePreviewRows.map((row, i) => ({
      stopId: `new-${Date.now()}-${i}`,
      isNew: true,
      stopName: row.name,
      latitude: row.latitude,
      longitude: row.longitude,
      time: row.time,
    }))
    updateCurrentTripStops(staged)
    setPasteOpen(false)
    setPasteText('')
    toast.success(`Staged ${staged.length} stops in the editor. Click "Save this trip" to save.`)
  }

  const handleOpenDuplicate = (route) => {
    setDuplicateTarget(route)
    setDuplicateName(`${route.name} (Copy)`)
    setDuplicateBusId('')
    setDuplicateError('')
  }

  const handleDuplicateSubmit = async (event) => {
    event.preventDefault()
    if (!duplicateTarget) return
    if (!duplicateName.trim() || !duplicateBusId) {
      setDuplicateError('Enter a route name and choose a bus (required by the current backend).')
      return
    }
    setDuplicateSubmitting(true)
    setDuplicateError('')
    try {
      const [mStops, eStops] = await Promise.all([
        getRouteStops(duplicateTarget.id, 'MORNING').catch(() => []),
        getRouteStops(duplicateTarget.id, 'EVENING').catch(() => []),
      ])
      const morning = normalizeStopsForEditor(mStops, 'MORNING')
      const evening = normalizeStopsForEditor(eStops, 'EVENING')
      if (morning.length < 2) {
        setDuplicateError('Source route must have at least 2 morning stops to duplicate.')
        return
      }
      const created = await createRoute({
        busId: Number(duplicateBusId),
        name: duplicateName.trim(),
        stops: morning.map((st, idx) => ({
          stopId: st.stopId,
          morningTime: st.time || '07:30',
          eveningTime: evening[evening.length - 1 - idx]?.time || '17:00',
        })),
      })
      if (morning.length >= 2) {
        await replaceRouteStops(created.id, {
          tripType: 'MORNING',
          stops: morning.map((st) => ({ stopId: st.stopId, time: st.time })),
        })
      }
      if (evening.length >= 2) {
        await replaceRouteStops(created.id, {
          tripType: 'EVENING',
          stops: evening.map((st) => ({ stopId: st.stopId, time: st.time })),
        })
      }
      setRoutes((prev) => [...prev, created])
      setDuplicateTarget(null)
      toast.success(`Duplicated "${duplicateTarget.name}" as "${created.name}".`)
      retryLoad()
    } catch (err) {
      setDuplicateError(err?.message || 'Failed to duplicate route.')
    } finally {
      setDuplicateSubmitting(false)
    }
  }

  const handleMoveStopMarker = async (stop, lat, lng) => {
    try {
      const updated = await updateStop(stop.stopId, { latitude: lat, longitude: lng })
      setEditorStops((prev) => ({
        MORNING: prev.MORNING.map((s) =>
          s.stopId === stop.stopId ? { ...s, latitude: updated.latitude, longitude: updated.longitude } : s
        ),
        EVENING: prev.EVENING.map((s) =>
          s.stopId === stop.stopId ? { ...s, latitude: updated.latitude, longitude: updated.longitude } : s
        ),
      }))
      setEditorPaths({ MORNING: '', EVENING: '' })
      toast.success(`Moved "${stop.stopName}". Road path cleared — regenerate after saving.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to move stop.')
    }
  }

  const handleRenameStopSubmit = async (event) => {
    event.preventDefault()
    if (!renameStopTarget || !renameStopValue.trim()) return
    try {
      const updated = await updateStop(renameStopTarget.stopId, { name: renameStopValue.trim() })
      setEditorStops((prev) => ({
        MORNING: prev.MORNING.map((s) => (s.stopId === updated.id ? { ...s, stopName: updated.name } : s)),
        EVENING: prev.EVENING.map((s) => (s.stopId === updated.id ? { ...s, stopName: updated.name } : s)),
      }))
      setCollegeStops((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setRenameStopTarget(null)
      setRenameStopValue('')
      toast.success(`Renamed stop to "${updated.name}".`)
    } catch (err) {
      toast.error(err?.message || 'Failed to rename stop.')
    }
  }

  const handleMoveStopOrder = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= editorStops[activeTrip].length || fromIdx === toIdx) return
    const next = [...editorStops[activeTrip]]
    const [moved] = next.splice(fromIdx, 1)
    next.splice(toIdx, 0, moved)
    updateCurrentTripStops(next)
  }

  const handleCreateRoute = async (event) => {
    event.preventDefault()
    if (!newRouteName.trim() || !newRouteBusId) {
      setNewRouteError('Enter a route name and choose a bus.')
      return
    }
    const selectedBus = buses.find((b) => String(b.id) === String(newRouteBusId))
    const draftRoute = {
      id: null,
      isDraft: true,
      name: newRouteName.trim(),
      busId: Number(newRouteBusId),
      busNumber: selectedBus?.busNumber || '',
      active: true,
    }
    setNewRouteOpen(false)
    setNewRouteName('')
    setNewRouteBusId('')
    setNewRouteError('')
    setEditingRoute(draftRoute)
    setActiveTrip('MORNING')
    setEditorStops({ MORNING: [], EVENING: [] })
    setEditorPaths({ MORNING: '', EVENING: '' })
    setEditorBannerError('')
    setJustSavedTrip(false)
    setCopyReverseNotice('')
    setDirtyTrips({ MORNING: false, EVENING: false })
    setEditorLoading(false)
  }

  const filteredCollegeStops = useMemo(() => {
    const q = stopSearch.trim().toLowerCase()
    if (!q) return collegeStops
    return collegeStops.filter((s) => s.name?.toLowerCase().includes(q))
  }, [collegeStops, stopSearch])

  const columns = [
    {
      key: 'name',
      label: 'Route',
      sortable: true,
      render: (r) => <span className="font-label text-light-on-surface">{r.name}</span>,
    },
    {
      key: 'busId',
      label: 'Bus',
      render: (r) => busById[r.busId]?.busNumber || `#${r.busId}`,
    },
    {
      key: 'counts',
      label: 'Stops (AM / PM)',
      render: (r) => {
        const meta = routeMetaMap[r.id]
        return (
          <span className="tabular-nums text-light-on-surface-muted">
            {meta ? `${meta.morningCount} / ${meta.eveningCount}` : '—'}
          </span>
        )
      },
    },
    {
      key: 'paths',
      label: 'Road path',
      render: (r) => {
        const meta = routeMetaMap[r.id]
        return (
          <div className="flex items-center gap-1.5">
            <Badge variant={meta?.morningPathReady ? 'success' : 'neutral'}>AM</Badge>
            <Badge variant={meta?.eveningPathReady ? 'success' : 'neutral'}>PM</Badge>
          </div>
        )
      },
    },
    {
      key: 'active',
      label: 'Status',
      render: (r) => (
        <Badge variant={r.active ? 'success' : 'warning'} dot>
          {r.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-2.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => openEditor(r)}
            className="font-label text-label-md text-live hover:underline"
          >
            Edit stops
          </button>
          <button
            type="button"
            onClick={() => handleOpenDuplicate(r)}
            className="font-label text-label-md text-light-on-surface-muted hover:text-live hover:underline"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={() => (r.active ? setConfirmRoute(r) : handleToggleRouteActive(r))}
            className="font-label text-label-md text-light-on-surface-muted hover:text-light-on-surface hover:underline"
          >
            {r.active ? 'Deactivate' : 'Activate'}
          </button>
        </div>
      ),
    },
  ]

  if (editingRoute) {
    const currentStops = editorStops[activeTrip] || []
    const currentPolyline = editorPaths[activeTrip] || ''

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="secondary" icon="arrow_back" onClick={handleBackToList}>
              Back
            </Button>
            <div>
              <h1 className="font-headline text-headline-lg text-light-on-surface">
                {editingRoute.name}
              </h1>
              <p className="font-body text-body-sm text-light-on-surface-muted">
                Bus {busById[editingRoute.busId]?.busNumber || `#${editingRoute.busId}`}
                {hasUnsavedChanges ? ' · Unsaved changes' : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setPasteOpen(true)}>
              Paste stops
            </Button>
            <Button variant="secondary" onClick={handleCopyOtherTripReversed}>
              Copy as reverse
            </Button>
            <Button
              variant="secondary"
              loading={generatingPath}
              onClick={handleGeneratePath}
            >
              {generatingPath ? 'Generating...' : 'Generate road path'}
            </Button>
            <Button variant="primary" loading={savingTrip} onClick={handleSaveTrip}>
              {savingTrip ? 'Saving...' : 'Save this trip'}
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 w-fit rounded-lg bg-light-surface-card border border-light-outline-variant">
          {['MORNING', 'EVENING'].map((trip) => (
            <button
              key={trip}
              type="button"
              onClick={() => {
                setActiveTrip(trip)
                setEditorBannerError('')
                setCopyReverseNotice('')
                setJustSavedTrip(false)
              }}
              className={[
                'px-4 py-1.5 rounded-sm font-label text-label-md transition-colors',
                activeTrip === trip
                  ? 'bg-live-container text-live'
                  : 'text-light-on-surface-muted hover:text-light-on-surface',
              ].join(' ')}
            >
              {trip === 'MORNING' ? 'Morning' : 'Evening'}
              {dirtyTrips[trip] ? ' *' : ''}
            </button>
          ))}
        </div>

        {copyReverseNotice ? (
          <div
            role="status"
            className="p-3 rounded-lg border border-warning/40 bg-warning/10 text-light-on-surface font-body text-body-sm"
          >
            {copyReverseNotice}
          </div>
        ) : null}

        {editorBannerError ? (
          <div
            role="alert"
            className="p-3 rounded-lg border border-error/40 bg-error/10 text-error font-body text-body-sm"
          >
            {editorBannerError}
          </div>
        ) : null}

        {justSavedTrip ? (
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-live/30 bg-live-container text-live font-body text-body-sm">
            <span>Trip saved. Generate the road path so ETAs and polylines match the new stops.</span>
            <Button variant="primary" loading={generatingPath} onClick={handleGeneratePath}>
              Generate road path
            </Button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 flex flex-col gap-3">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                {activeTrip === 'MORNING' ? 'Morning' : 'Evening'} stops ({currentStops.length})
              </h2>

              {editorLoading ? (
                <p className="text-body-sm text-light-on-surface-muted">Loading stops...</p>
              ) : currentStops.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-muted">
                  No stops yet. Click the map to create a stop or pick an existing stop below.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {currentStops.map((stop, idx) => (
                    <li
                      key={stop.stopId}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null) {
                          handleMoveStopOrder(dragIndex, idx)
                          setDragIndex(null)
                        }
                      }}
                      className="flex items-center gap-2 p-2.5 rounded-lg border border-light-outline-variant bg-light-surface"
                    >
                      <span className="w-6 h-6 rounded-full bg-live text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-label text-label-md text-light-on-surface truncate">
                          {stop.stopName}
                        </p>
                        {stop.typicalArrival && stop.sampleCount >= 5 ? (
                          <p className="text-label-sm text-light-on-surface-muted truncate">
                            Usually arrives {stop.typicalArrival}
                            {typeof stop.typicalDelayMinutes === 'number' && stop.typicalDelayMinutes !== 0
                              ? ` (${stop.typicalDelayMinutes > 0 ? '+' : ''}${stop.typicalDelayMinutes} min)`
                              : ' (on time)'}
                            {' · '}{stop.sampleCount} trips
                          </p>
                        ) : null}
                      </div>
                      <TimePicker12h
                        ariaLabel={`Time for ${stop.stopName}`}
                        value={stop.time}
                        defaultPeriod={activeTrip === 'EVENING' ? 'PM' : 'AM'}
                        onChange={(nextVal) => {
                          updateCurrentTripStops((list) =>
                            list.map((item, i) => (i === idx ? { ...item, time: nextVal } : item))
                          )
                        }}
                      />
                      <button
                        type="button"
                        aria-label={`Rename ${stop.stopName}`}
                        onClick={() => {
                          setRenameStopTarget(stop)
                          setRenameStopValue(stop.stopName)
                        }}
                        className="text-xs text-live hover:underline"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${stop.stopName} up`}
                        disabled={idx === 0}
                        onClick={() => handleMoveStopOrder(idx, idx - 1)}
                        className="text-xs text-light-on-surface-muted disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${stop.stopName} down`}
                        disabled={idx === currentStops.length - 1}
                        onClick={() => handleMoveStopOrder(idx, idx + 1)}
                        className="text-xs text-light-on-surface-muted disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${stop.stopName}`}
                        onClick={() =>
                          updateCurrentTripStops((list) => list.filter((_, i) => i !== idx))
                        }
                        className="text-xs text-error hover:underline"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-light-outline-variant bg-light-surface-card p-4 flex flex-col gap-3">
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                Add existing college stop
              </h3>
              <Input
                aria-label="Search college stops"
                type="search"
                placeholder="Search stops..."
                value={stopSearch}
                onChange={(e) => setStopSearch(e.target.value)}
              />
              <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
                {filteredCollegeStops.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleAddExistingStop(s)}
                    className="px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface text-body-sm hover:border-live hover:text-live"
                  >
                    + {s.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="h-[360px] rounded-xl border border-light-outline-variant bg-light-surface-card flex items-center justify-center text-body-sm text-light-on-surface-muted">
                  Loading map...
                </div>
              }
            >
              <RouteMap
              stops={currentStops}
              polyline={currentPolyline}
              onMapClick={(lat, lng) => {
                setAddStopModal({ lat, lng })
                setNewStopName('')
                setNewStopCoords(`${lat.toFixed(5)}, ${lng.toFixed(5)}`)
              }}
              onMoveStop={handleMoveStopMarker}
              />
            </Suspense>
          </ErrorBoundary>
        </div>

        <Modal open={Boolean(addStopModal)} onClose={() => setAddStopModal(null)} title="Add stop at map point">
          <form onSubmit={handleCreateStopFromMap} className="flex flex-col gap-4">
            <Input
              label="Stop name"
              value={newStopName}
              onChange={(e) => setNewStopName(e.target.value)}
              placeholder="e.g. Guindy Metro"
            />
            <Input
              label="Coordinates (lat, lng)"
              value={newStopCoords}
              onChange={(e) => setNewStopCoords(e.target.value)}
              placeholder="13.1234, 79.9123"
              helperText="Accepts Google Maps format: lat, lng"
            />
            <footer className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAddStopModal(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Create stop
              </Button>
            </footer>
          </form>
        </Modal>

        <Modal open={Boolean(renameStopTarget)} onClose={() => setRenameStopTarget(null)} title="Rename stop">
          <form onSubmit={handleRenameStopSubmit} className="flex flex-col gap-4">
            <Input
              label="Stop name"
              value={renameStopValue}
              onChange={(e) => setRenameStopValue(e.target.value)}
            />
            <footer className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRenameStopTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save name
              </Button>
            </footer>
          </form>
        </Modal>
        <Modal open={pasteOpen} onClose={() => setPasteOpen(false)} title="Paste stops">
          <div className="flex flex-col gap-4">
            <p className="text-body-sm text-light-on-surface-muted">
              One stop per line: <code>Stop name, 13.1234, 79.9123, 07:15</code> (time optional).
              Nothing is saved until you press <strong>Save this trip</strong>.
            </p>
            <textarea
              aria-label="Paste stops lines"
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Tambaram, 12.9249, 80.1000, 07:15\nGuindy Metro, 13.0067, 80.2206, 07:40'}
              className="w-full p-3 rounded-lg border border-light-outline-variant bg-light-surface text-body-sm font-mono focus:outline-none focus:border-live"
            />
            {pastePreviewRows.length > 0 ? (
              <div className="max-h-56 overflow-y-auto border border-light-outline-variant rounded-lg">
                <table className="w-full text-left text-body-sm">
                  <thead className="bg-light-surface border-b border-light-outline-variant">
                    <tr>
                      <th className="p-2">#</th>
                      <th className="p-2">Name</th>
                      <th className="p-2">Coords</th>
                      <th className="p-2">Time</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pastePreviewRows.map((row) => (
                      <tr key={row.rowNumber} className="border-b border-light-outline-variant last:border-b-0">
                        <td className="p-2 tabular-nums">{row.rowNumber}</td>
                        <td className="p-2">{row.name || '—'}</td>
                        <td className="p-2 tabular-nums">
                          {row.latitude !== null && row.longitude !== null
                            ? `${row.latitude.toFixed(4)}, ${row.longitude.toFixed(4)}`
                            : 'Invalid'}
                        </td>
                        <td className="p-2 tabular-nums">{row.time || '—'}</td>
                        <td className="p-2">
                          {row.errors.length === 0 ? (
                            <Badge variant="success">OK</Badge>
                          ) : (
                            <span className="text-error text-xs">{row.errors.join(' ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <footer className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setPasteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={pastePreviewRows.length === 0 || pasteHasErrors}
                onClick={handleApplyPastedStops}
              >
                Apply to editor ({pastePreviewRows.length})
              </Button>
            </footer>
          </div>
        </Modal>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Routes & Stops</h1>
          <p className="font-body text-body-md text-light-on-surface-muted tabular-nums">
            {routes.length} {routes.length === 1 ? 'route' : 'routes'} configured.
          </p>
        </div>

        <Button variant="primary" icon="add" onClick={() => setNewRouteOpen(true)}>
          New route
        </Button>
      </div>

      {isOwnerWithoutCollege && colleges.length > 0 ? (
        <select
          aria-label="Select college"
          value={selectedCollegeId}
          onChange={(e) => {
            setLoading(true)
            setSelectedCollegeId(e.target.value)
          }}
          className="w-fit px-4 py-2.5 rounded-lg bg-light-surface-card border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-live"
        >
          {colleges.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
      ) : null}

      <DataTable
        columns={columns}
        data={routes}
        loading={loading}
        error={error}
        onRetry={retryLoad}
        initialSort={{ key: 'name', direction: 'asc' }}
        emptyTitle="No routes yet"
        emptyDescription="Create a route and assign its morning and evening stops."
      />

      <ConfirmDialog
        open={Boolean(confirmRoute)}
        title={confirmRoute ? `Deactivate ${confirmRoute.name}?` : ''}
        message="This route will be marked inactive and hidden from active schedules. You can reactivate it anytime."
        confirmLabel="Deactivate route"
        variant="danger"
        onCancel={() => setConfirmRoute(null)}
        onConfirm={() => {
          const target = confirmRoute
          setConfirmRoute(null)
          if (target) handleToggleRouteActive(target)
        }}
      />

      <Modal open={newRouteOpen} onClose={() => setNewRouteOpen(false)} title="New route">
        <form onSubmit={handleCreateRoute} className="flex flex-col gap-4">
          <Input
            label="Route name"
            placeholder="R-01 Tambaram Express"
            value={newRouteName}
            onChange={(e) => setNewRouteName(e.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-route-bus" className="font-label text-label-md text-light-on-surface">
              Bus
            </label>
            <select
              id="new-route-bus"
              value={newRouteBusId}
              onChange={(e) => setNewRouteBusId(e.target.value)}
              className="px-4 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-body-md"
            >
              <option value="">Select a bus...</option>
              {buses.filter((b) => b.active !== false).map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.busNumber} ({b.registrationNumber})
                </option>
              ))}
            </select>
          </div>
          <p className="text-body-sm text-light-on-surface-muted">
            Next, you'll click directly on the map to pick your stops.
          </p>
          {newRouteError ? (
            <p role="alert" className="text-body-sm text-error">
              {newRouteError}
            </p>
          ) : null}
          <footer className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewRouteOpen(false)} disabled={newRouteSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={newRouteSubmitting}>
              {newRouteSubmitting ? 'Opening map...' : 'Pick stops on map'}
            </Button>
          </footer>
        </form>
      </Modal>

      <Modal open={Boolean(duplicateTarget)} onClose={() => setDuplicateTarget(null)} title="Duplicate route">
        <form onSubmit={handleDuplicateSubmit} className="flex flex-col gap-4">
          <p className="text-body-sm text-light-on-surface-muted">
            Copies Morning and Evening stops from <strong>{duplicateTarget?.name}</strong>.
            The current database schema requires a bus on each route, so select a bus below.
          </p>
          <Input
            label="New route name"
            value={duplicateName}
            onChange={(e) => setDuplicateName(e.target.value)}
            placeholder="R-02 Express (Copy)"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="dup-route-bus" className="font-label text-label-md text-light-on-surface">
              Bus
            </label>
            <select
              id="dup-route-bus"
              value={duplicateBusId}
              onChange={(e) => setDuplicateBusId(e.target.value)}
              className="px-4 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-body-md"
            >
              <option value="">Select a bus...</option>
              {buses.filter((b) => b.active !== false).map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.busNumber} ({b.registrationNumber})
                </option>
              ))}
            </select>
          </div>
          {duplicateError ? (
            <p role="alert" className="text-body-sm text-error">
              {duplicateError}
            </p>
          ) : null}
          <footer className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDuplicateTarget(null)} disabled={duplicateSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={duplicateSubmitting}>
              {duplicateSubmitting ? 'Duplicating...' : 'Duplicate route'}
            </Button>
          </footer>
        </form>
      </Modal>
    </div>
  )
}
