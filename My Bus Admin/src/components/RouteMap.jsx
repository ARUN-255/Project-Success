import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

maplibregl.setWorkerUrl(maplibreWorkerUrl)
import { decodePolyline5 } from '../utils/polyline'

const DEFAULT_CENTER = [80.2707, 13.0827] // Chennai [lng, lat]
const ROUTE_SOURCE_ID = 'route-road-path'

function ensureRouteLayer(map, coords) {
  if (!map || !map.getStyle()) return
  const geojson = {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: coords },
  }

  const existing = map.getSource(ROUTE_SOURCE_ID)
  if (existing) {
    existing.setData(geojson)
    return
  }

  map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data: geojson })
  map.addLayer({
    id: 'route-road-casing',
    type: 'line',
    source: ROUTE_SOURCE_ID,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 8 },
  })
  map.addLayer({
    id: 'route-road-line',
    type: 'line',
    source: ROUTE_SOURCE_ID,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#2563eb', 'line-width': 4.5 },
  })
}

export default function RouteMap({
  stops = [],
  polyline = '',
  onMapClick,
  onMoveStop,
}) {
  const mapKey = import.meta.env.VITE_MAP_KEY || ''
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef([])
  const polylineCoordsRef = useRef([])
  const onMapClickRef = useRef(onMapClick)
  const onMoveStopRef = useRef(onMoveStop)
  const [tileError, setTileError] = useState(false)
  const [mapError, setMapError] = useState('')

  useEffect(() => {
    onMapClickRef.current = onMapClick
  }, [onMapClick])

  useEffect(() => {
    onMoveStopRef.current = onMoveStop
  }, [onMoveStop])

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
    } catch (err) {
      console.error('Failed to initialize RouteMap:', err)
      const msg = err?.message || 'Map failed to load. Try refreshing.'
      queueMicrotask(() => setMapError(msg))
      return undefined
    }

    map.addControl(new maplibregl.NavigationControl(), 'top-right')

    const syncRouteLayer = () => {
      try {
        ensureRouteLayer(map, polylineCoordsRef.current)
      } catch {
        // Style not ready yet; styledata/load will retry.
      }
    }

    map.on('styledata', syncRouteLayer)
    map.on('load', syncRouteLayer)
    map.on('error', (event) => {
      const status = event?.error?.status
      if (status === 401 || status === 403 || status === 404) {
        setTileError(true)
      }
    })

    map.on('click', (e) => {
      if (typeof onMapClickRef.current === 'function') {
        onMapClickRef.current(e.lngLat.lat, e.lngLat.lng)
      }
    })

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

    stops.forEach((stop, index) => {
      const lat = Number(stop.latitude)
      const lng = Number(stop.longitude)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

      const el = document.createElement('div')
      el.className =
        'w-7 h-7 rounded-full bg-[#2563eb] text-white border-2 border-white shadow flex items-center justify-center text-xs font-bold cursor-grab'
      el.textContent = String(index + 1)
      el.title = `${index + 1}. ${stop.stopName || 'Stop'}`

      const marker = new maplibregl.Marker({ element: el, draggable: Boolean(onMoveStopRef.current) })
        .setLngLat([lng, lat])
        .addTo(map)

      marker.on('dragend', () => {
        const pos = marker.getLngLat()
        if (typeof onMoveStopRef.current === 'function') {
          onMoveStopRef.current(stop, pos.lat, pos.lng)
        }
      })

      markersRef.current.push(marker)
      bounds.extend([lng, lat])
      hasPoint = true
    })

    const coords = decodePolyline5(polyline)
    polylineCoordsRef.current = coords
    try {
      ensureRouteLayer(map, coords)
    } catch {
      // Wait for styledata/load to attach the layer.
    }

    coords.forEach((c) => {
      bounds.extend(c)
      hasPoint = true
    })

    if (hasPoint) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 300 })
    }
  }, [stops, polyline])

  if (mapError) {
    return (
      <div
        role="alert"
        aria-label="Route map error"
        className="w-full h-[360px] rounded-xl border border-dashed border-slate-300 bg-white flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <p className="font-semibold text-slate-800">Map failed to load. Try refreshing.</p>
        <p className="text-sm text-slate-500 max-w-md">{mapError}</p>
      </div>
    )
  }

  if (!mapKey) {
    return (
      <div
        role="region"
        aria-label="Route map unavailable"
        className="w-full h-[460px] rounded-xl border border-dashed border-light-outline-variant bg-light-surface-card flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <p className="font-headline text-headline-sm text-light-on-surface">Map key not configured</p>
        <p className="font-body text-body-sm text-light-on-surface-muted max-w-md">
          Set <code>VITE_MAP_KEY</code> (MapTiler API key) in <code>My Bus Admin/.env</code> and
          restart the dev server to view the interactive route map and road polyline.
        </p>
      </div>
    )
  }

  return (
    <div className="relative w-full h-[460px] rounded-xl border border-light-outline-variant overflow-hidden">
      <div ref={containerRef} aria-label="Route editor map" className="w-full h-full" />
      {tileError ? (
        <div
          role="status"
          className="absolute top-3 left-3 right-12 px-3 py-2 rounded-lg bg-light-surface-card/95 border border-error/40 text-error text-body-sm shadow"
        >
          Map tiles failed to load (check your <code>VITE_MAP_KEY</code> and domain restrictions in MapTiler).
        </div>
      ) : null}
    </div>
  )
}
