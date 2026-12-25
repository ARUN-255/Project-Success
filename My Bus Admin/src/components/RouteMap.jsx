import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { decodePolyline5 } from '../utils/polyline'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

const DEFAULT_CENTER = [80.2707, 13.0827] // Chennai [lng, lat]
const ROUTE_SOURCE_ID = 'route-road-path'

function parseCoordinates(input) {
  const raw = input.trim()

  // 1. DMS format copied from Google Maps: 13°11'40.6"N 79°38'47.2"E
  const dmsRegex = /^(\d+(?:\.\d+)?)\s*[°º]\s*(\d+(?:\.\d+)?)\s*['’′]\s*(\d+(?:\.\d+)?)\s*["”″]?\s*([NSns])\s*[,\s]+(\d+(?:\.\d+)?)\s*[°º]\s*(\d+(?:\.\d+)?)\s*['’′]\s*(\d+(?:\.\d+)?)\s*["”″]?\s*([EWew])$/
  const dms = raw.match(dmsRegex)
  if (dms) {
    let lat = Number(dms[1]) + Number(dms[2]) / 60 + Number(dms[3]) / 3600
    let lng = Number(dms[5]) + Number(dms[6]) / 60 + Number(dms[7]) / 3600
    if (dms[4].toUpperCase() === 'S') lat = -lat
    if (dms[8].toUpperCase() === 'W') lng = -lng
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng }
  }

  // 2. Decimal with cardinal letters: 13.1946 N, 79.6464 E
  const card = raw.match(/^(\d+(?:\.\d+)?)\s*°?\s*([NSns])\s*[,\s]+(\d+(?:\.\d+)?)\s*°?\s*([EWew])$/)
  if (card) {
    let lat = Number(card[1])
    let lng = Number(card[3])
    if (card[2].toUpperCase() === 'S') lat = -lat
    if (card[4].toUpperCase() === 'W') lng = -lng
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng }
  }

  // 3. Plain decimal: 13.1946, 79.6464 or 13.1946 79.6464
  const dec = raw.match(/^(-?\d+(?:\.\d+)?)\s*[,\s]+(-?\d+(?:\.\d+)?)$/)
  if (dec) {
    const lat = Number(dec[1])
    const lng = Number(dec[2])
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat, lng }
    }
  }

  return null
}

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
    paint: { 'line-color': '#22C55E', 'line-width': 4.5 },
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
  const searchMarkerRef = useRef(null)
  const polylineCoordsRef = useRef([])
  const onMapClickRef = useRef(onMapClick)
  const onMoveStopRef = useRef(onMoveStop)

  const [tileError, setTileError] = useState(false)
  const [mapError, setMapError] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState([])
  const [searchError, setSearchError] = useState('')
  const [pinnedPlace, setPinnedPlace] = useState(null)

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
    map.on('error', (event) => {
      const status = event?.error?.status
      if (status === 401 || status === 403 || status === 404) {
        setTileError(true)
      }
    })
    map.on('styledata', () => {
      if (polylineCoordsRef.current.length > 0) {
        try {
          ensureRouteLayer(map, polylineCoordsRef.current)
        } catch {
          // Ignore until style finishes loading.
        }
      }
    })
    map.on('click', (event) => {
      if (typeof onMapClickRef.current === 'function') {
        onMapClickRef.current(event.lngLat.lat, event.lngLat.lng)
      }
    })

    mapRef.current = map
    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      if (searchMarkerRef.current) {
        searchMarkerRef.current.remove()
        searchMarkerRef.current = null
      }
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
      el.className = 'w-7 h-7 rounded-full bg-[#22C55E] text-[#052010] border-2 border-white shadow font-bold text-xs flex items-center justify-center cursor-pointer'
      el.textContent = String(index + 1)
      el.title = stop.stopName || `Stop ${index + 1}`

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

  const flyToAndPin = (lat, lng, label) => {
    const map = mapRef.current
    setPinnedPlace({ lat, lng, label })
    setSearchResults([])
    setSearchError('')
    if (!map) return

    if (searchMarkerRef.current) {
      searchMarkerRef.current.remove()
      searchMarkerRef.current = null
    }
    const el = document.createElement('div')
    el.className = 'w-5 h-5 rounded-full bg-[#22C55E] border-[3px] border-white shadow-[0_0_16px_rgba(34,197,94,0.85)]'
    el.title = label
    searchMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .addTo(map)

    map.flyTo({ center: [lng, lat], zoom: 16, speed: 1.4, essential: true })
  }

  const handleSearchSubmit = async (event) => {
    event.preventDefault()
    const query = searchQuery.trim()
    if (!query) return
    setSearchError('')

    const coords = parseCoordinates(query)
    if (coords) {
      flyToAndPin(coords.lat, coords.lng, `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`)
      return
    }

    if (!mapKey) {
      setSearchError('Map key not configured for address search.')
      return
    }

    setSearching(true)
    try {
      // 1. Primary: OpenStreetMap Nominatim scoped to India (great for colleges & local landmarks)
      let results = []
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&addressdetails=1&countrycodes=in&limit=5`
        const nomRes = await fetch(nomUrl, { headers: { Accept: 'application/json' } })
        if (nomRes.ok) {
          const nomData = await nomRes.json()
          if (Array.isArray(nomData)) {
            results = nomData
              .map((item) => ({
                id: `nom-${item.place_id}`,
                label: item.display_name || 'Location',
                lat: Number(item.lat),
                lng: Number(item.lon),
              }))
              .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
          }
        }
      } catch {
        // Fall through to MapTiler fallback.
      }

      // 2. Fallback: MapTiler Geocoding strictly scoped to India + Chennai/Tiruvallur proximity
      if (results.length === 0 && mapKey) {
        const mtUrl = `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${encodeURIComponent(mapKey)}&country=in&autocomplete=true&proximity=${DEFAULT_CENTER[0]},${DEFAULT_CENTER[1]}&limit=5`
        const res = await fetch(mtUrl)
        if (!res.ok) throw new Error(`Search failed (${res.status})`)
        const data = await res.json()
        const features = Array.isArray(data?.features) ? data.features : []
        results = features
          .map((f) => ({
            id: f.id,
            label: f.place_name || f.text || 'Location',
            lat: Number(f.center?.[1]),
            lng: Number(f.center?.[0]),
          }))
          .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng))
      }

      if (results.length === 0) {
        setSearchResults([])
        setSearchError('No matching locations in India found. Try a shorter name or paste lat, lng.')
        return
      }
      setSearchResults(results)
    } catch (err) {
      setSearchError(err?.message || 'Could not search location.')
    } finally {
      setSearching(false)
    }
  }

  const handleAddPinnedStop = () => {
    if (!pinnedPlace) return
    if (typeof onMapClickRef.current === 'function') {
      onMapClickRef.current(pinnedPlace.lat, pinnedPlace.lng)
    }
  }

  if (mapError) {
    return (
      <div
        role="alert"
        aria-label="Route map error"
        className="w-full h-[460px] rounded-xl border border-dashed border-light-outline-variant bg-light-surface-card flex flex-col items-center justify-center p-6 text-center gap-2"
      >
        <p className="font-semibold text-light-on-surface">Map failed to load. Try refreshing.</p>
        <p className="text-sm text-light-on-surface-muted max-w-md">{mapError}</p>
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
    <div className="flex flex-col gap-2.5">
      <div className="relative">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <input
            type="text"
            aria-label="Search address or coordinates"
            placeholder="Search place/address or paste coordinates (e.g. 13.0418, 80.2341)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 px-3.5 py-2 rounded-lg bg-[#0D1318] border border-[#222D37] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22C55E]"
          />
          <button
            type="submit"
            disabled={searching}
            className="w-[108px] py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-sm font-semibold text-[#052010] disabled:opacity-60 transition shrink-0 text-center"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        {searchResults.length > 0 ? (
          <ul className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl bg-[#11171D] border border-[#222D37] shadow-xl overflow-hidden divide-y divide-[#1E2832]">
            {searchResults.map((res) => (
              <li key={res.id}>
                <button
                  type="button"
                  onClick={() => flyToAndPin(res.lat, res.lng, res.label)}
                  className="w-full text-left px-3.5 py-2.5 hover:bg-[#17212A] transition flex flex-col gap-0.5"
                >
                  <span className="text-xs font-semibold text-white">{res.label}</span>
                  <span className="text-[11px] text-slate-400">
                    {res.lat.toFixed(5)}, {res.lng.toFixed(5)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {searchError ? (
          <p role="alert" className="mt-1.5 text-xs text-red-400">{searchError}</p>
        ) : null}

        {pinnedPlace ? (
          <div className="mt-2 px-3 py-2 rounded-lg bg-[#10261A] border border-[#22C55E]/35 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#86EFAC] truncate">{pinnedPlace.label}</p>
              <p className="text-[11px] text-slate-300">
                {pinnedPlace.lat.toFixed(5)}, {pinnedPlace.lng.toFixed(5)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddPinnedStop}
                className="px-3 py-1 rounded-md bg-[#22C55E] hover:bg-[#16A34A] text-xs font-semibold text-[#052010] transition"
              >
                + Add stop here
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinnedPlace(null)
                  if (searchMarkerRef.current) {
                    searchMarkerRef.current.remove()
                    searchMarkerRef.current = null
                  }
                }}
                className="px-2 py-1 text-xs text-slate-400 hover:text-white transition"
              >
                Clear
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="relative w-full h-[420px] rounded-xl border border-light-outline-variant overflow-hidden">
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
    </div>
  )
}
