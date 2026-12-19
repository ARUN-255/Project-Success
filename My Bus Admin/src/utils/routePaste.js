import { timeToMinutes } from './routeValidation'

// Rough bounding box for India (mainland + islands)
export const INDIA_BOUNDS = {
  minLat: 6.0,
  maxLat: 38.0,
  minLon: 68.0,
  maxLon: 98.0,
}

const COORD_PAIR_RE = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/

/**
 * Parses a Google Maps style coordinate pair like "13.1234, 79.9123" or "13.1234,79.9123".
 * Returns { lat, lng, error } where error is null if valid within India bounds.
 */
export function parseCoordPair(raw) {
  if (typeof raw !== 'string') {
    return { lat: null, lng: null, error: 'Enter coordinates as "lat, lng".' }
  }
  const match = raw.match(COORD_PAIR_RE)
  if (!match) {
    return { lat: null, lng: null, error: 'Use "lat, lng" format (e.g. 13.1234, 79.9123).' }
  }
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { lat: null, lng: null, error: 'Invalid latitude or longitude.' }
  }
  if (
    lat < INDIA_BOUNDS.minLat ||
    lat > INDIA_BOUNDS.maxLat ||
    lng < INDIA_BOUNDS.minLon ||
    lng > INDIA_BOUNDS.maxLon
  ) {
    return { lat, lng, error: 'Coordinates are outside India bounds.' }
  }
  return { lat, lng, error: null }
}

function splitLine(line) {
  if (line.includes('\t')) {
    return line.split('\t').map((part) => part.trim())
  }
  return line.split(',').map((part) => part.trim())
}

/**
 * Parses multi-line stop input like:
 *   Stop name, 13.1234, 79.9123, 07:15
 * Also accepts tab-separated rows or rows without time (time left empty).
 * Returns an array of preview rows with per-row `errors: string[]`.
 */
export function parsePastedStops(text) {
  if (typeof text !== 'string' || !text.trim()) return []

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  let prevMinutes = -1

  return lines.map((line, index) => {
    const parts = splitLine(line)
    const errors = []

    const name = (parts[0] || '').trim()
    const rawLat = parts[1] ?? ''
    const rawLng = parts[2] ?? ''
    const rawTime = (parts[3] ?? '').trim()

    if (!name) {
      errors.push('Stop name is required.')
    }

    const lat = Number(rawLat)
    const lng = Number(rawLng)
    const validLat = rawLat !== '' && Number.isFinite(lat) && lat >= -90 && lat <= 90
    const validLng = rawLng !== '' && Number.isFinite(lng) && lng >= -180 && lng <= 180

    if (!validLat || !validLng) {
      errors.push('Invalid coordinates.')
    } else if (
      lat < INDIA_BOUNDS.minLat ||
      lat > INDIA_BOUNDS.maxLat ||
      lng < INDIA_BOUNDS.minLon ||
      lng > INDIA_BOUNDS.maxLon
    ) {
      errors.push('Coordinates are outside India bounds.')
    }

    let time = ''
    if (rawTime) {
      const minutes = timeToMinutes(rawTime)
      if (minutes === null) {
        errors.push('Time must be in HH:mm format.')
      } else {
        if (prevMinutes >= 0 && minutes <= prevMinutes) {
          errors.push('Time must be later than the previous stop.')
        }
        prevMinutes = minutes
        time = rawTime
      }
    }

    return {
      rowNumber: index + 1,
      raw: line,
      name,
      latitude: validLat ? lat : null,
      longitude: validLng ? lng : null,
      time,
      errors,
    }
  })
}
