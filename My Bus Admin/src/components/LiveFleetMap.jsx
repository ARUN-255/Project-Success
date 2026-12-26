import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

const DEFAULT_CENTER = [80.2707, 13.0827] // Chennai [lng, lat]

const STATUS_MARKER_COLORS = {
  RUNNING: '#16a34a',
  SIGNAL_LOST: '#d97706',
  NOT_STARTED_LATE: '#dc2626',
  SCHEDULED: '#64748b',
  NOT_RUNNING_TODAY: '#94a3b8',
}

export default function LiveFleetMap({ routes = [], selectedRouteId = null, onSelectRoute }) {
  const mapKey = import.meta.env.VITE_MAP_KEY || ''
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const onSelectRouteRef = useRef(onSelectRoute)
  const [tileError, setTileError] = useState(false)
  const [mapError, setMapError] = useState('')

  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute
  }, [onSelectRoute])

  useEffect(() => {
    if (!mapKey || !containerRef.current) return undefined

    const styleUrl = `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(mapKey)}`
    let map
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: styleUrl,
        center: DEFAULT_CENTER,
        zoom: 11,
      })
      map.addControl(new maplibregl.NavigationControl(), 'top-right')
      map.on('error', (event) => {
        const status = event?.error?.status
        if (status === 401 || status === 403 || status === 404) {
          setTileError(true)
        }
      })
    } catch (err) {
      console.error('Failed to initialize LiveFleetMap:', err)
      const msg = err?.message || 'Map failed to load. Try refreshing.'
      queueMicrotask(() => setMapError(msg))
      return undefined
    }

    mapRef.current = map
    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
    }
  }, [mapKey])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []

    const bounds = new maplibregl.LngLatBounds()
    let hasPoint = false

    routes.forEach((item) => {
      const ping = item.latestPing
      if (!ping) return
      const lat = Number(ping.lat)
      const lng = Number(ping.lon)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

      const color = STATUS_MARKER_COLORS[item.status] || '#2563eb'
      const isSelected = String(item.routeId) === String(selectedRouteId)

      const el = document.createElement('button')
      el.type = 'button'
      el.className = `px-2 py-1 rounded-full text-white text-xs font-bold border-2 shadow cursor-pointer transition ${
        isSelected ? 'border-slate-900 scale-110 ring-2 ring-white' : 'border-white'
      }`
      el.style.backgroundColor = color
      el.textContent = item.busNumber || item.routeName
      el.title = `${item.routeName} (${item.status})`
      el.addEventListener('click', () => {
        if (typeof onSelectRouteRef.current === 'function') {
          onSelectRouteRef.current(item.routeId)
        }
      })

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .addTo(map)

      markersRef.current.push(marker)
      bounds.extend([lng, lat])
      hasPoint = true
    })

    if (hasPoint) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 300 })
    }
  }, [routes, selectedRouteId])

  if (mapError) {
    return (
      <div
        role="alert"
        aria-label="Live fleet map error"
        className="w-full h-[360px] rounded-xl border border-dashed border-light-outline-variant bg-light-surface-card flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <p className="font-headline text-headline-sm text-light-on-surface">Map failed to load. Try refreshing.</p>
        <p className="font-body text-body-sm text-light-on-surface-muted max-w-md">{mapError}</p>
      </div>
    )
  }

  if (!mapKey) {
    return (
      <div
        role="region"
        aria-label="Live fleet map unavailable"
        className="w-full h-[360px] rounded-xl border border-dashed border-light-outline-variant bg-light-surface-card flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <p className="font-headline text-headline-sm text-light-on-surface">Map key not configured</p>
        <p className="font-body text-body-sm text-light-on-surface-muted max-w-md">
          Set <code>VITE_MAP_KEY</code> in <code>My Bus Admin/.env</code> to see live bus markers.
        </p>
      </div>
    )
  }

  return (
    <div className="relative w-full h-[360px] rounded-xl border border-light-outline-variant overflow-hidden">
      <div ref={containerRef} aria-label="Live fleet map" className="w-full h-full" />
      {tileError ? (
        <div
          role="status"
          className="absolute top-3 left-3 right-12 px-3 py-2 rounded-lg bg-light-surface-card/95 border border-error/40 text-error text-body-sm shadow"
        >
          Map tiles failed to load (check <code>VITE_MAP_KEY</code>).
        </div>
      ) : null}
    </div>
  )
}
