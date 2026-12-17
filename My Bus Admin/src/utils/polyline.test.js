import { describe, expect, it } from 'vitest'
import { decodePolyline5 } from './polyline'

describe('decodePolyline5', () => {
  it('returns an empty array for empty or non-string input', () => {
    expect(decodePolyline5('')).toEqual([])
    expect(decodePolyline5(null)).toEqual([])
    expect(decodePolyline5(undefined)).toEqual([])
  })

  it('decodes a standard Google precision-5 polyline into [lng, lat] pairs', () => {
    // Classic Google example: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453)
    const encoded = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
    const coords = decodePolyline5(encoded)

    expect(coords).toHaveLength(3)
    expect(coords[0][0]).toBeCloseTo(-120.2, 5)
    expect(coords[0][1]).toBeCloseTo(38.5, 5)
    expect(coords[1][0]).toBeCloseTo(-120.95, 5)
    expect(coords[1][1]).toBeCloseTo(40.7, 5)
    expect(coords[2][0]).toBeCloseTo(-126.453, 5)
    expect(coords[2][1]).toBeCloseTo(43.252, 5)
  })
})
