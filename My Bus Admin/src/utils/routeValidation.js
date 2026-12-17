const HH_MM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function toHHMM(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return ''
  const match = timeStr.match(/^(\d{2}:\d{2})/)
  return match ? match[1] : timeStr.slice(0, 5)
}

export function timeToMinutes(hhmm) {
  const match = String(hhmm || '').trim().match(HH_MM_RE)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Validates a trip stop list before PUT /api/v1/routes/{routeId}/stops.
 * Returns an error string if invalid, or null if valid.
 */
export function validateTripStops(stops) {
  if (!Array.isArray(stops) || stops.length < 2) {
    return 'A trip must have at least 2 stops.'
  }

  const seenIds = new Set()
  let prevMinutes = -1

  for (let i = 0; i < stops.length; i += 1) {
    const item = stops[i]
    if (seenIds.has(item.stopId)) {
      return `Stop "${item.stopName || item.stopId}" appears more than once in this trip.`
    }
    seenIds.add(item.stopId)

    const minutes = timeToMinutes(item.time)
    if (minutes === null) {
      return `Stop ${i + 1} (${item.stopName || 'stop'}) must have a valid time in HH:mm format.`
    }

    if (prevMinutes >= 0 && minutes <= prevMinutes) {
      return `Times must strictly increase along the stop list (check stop ${i + 1}: ${item.stopName || item.stopId}).`
    }
    prevMinutes = minutes
  }

  return null
}
