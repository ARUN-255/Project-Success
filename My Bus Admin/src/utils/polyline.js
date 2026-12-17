/**
 * Decode a Google Encoded Polyline (precision 5) into an array of [lng, lat] coordinates
 * suitable for GeoJSON LineString / MapLibre GL JS.
 */
export function decodePolyline5(encoded) {
  if (!encoded || typeof encoded !== 'string') return []

  const coords = []
  let index = 0
  let lat = 0
  let lng = 0

  while (index < encoded.length) {
    let shift = 0
    let result = 0
    let byte

    do {
      if (index >= encoded.length) break
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1
    lat += deltaLat

    shift = 0
    result = 0

    do {
      if (index >= encoded.length) break
      byte = encoded.charCodeAt(index++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)

    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1
    lng += deltaLng

    coords.push([lng / 1e5, lat / 1e5])
  }

  return coords
}
