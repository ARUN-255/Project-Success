import { describe, expect, it } from 'vitest'
import { parseCoordPair, parsePastedStops } from './routePaste'

describe('parseCoordPair', () => {
  it('accepts valid Google Maps style coordinates inside India', () => {
    expect(parseCoordPair('13.1234,79.9123')).toEqual({
      lat: 13.1234,
      lng: 79.9123,
      error: null,
    })
    expect(parseCoordPair('  12.9249 , 80.1000 ')).toEqual({
      lat: 12.9249,
      lng: 80.1,
      error: null,
    })
  })

  it('rejects malformed or out-of-range coordinates', () => {
    expect(parseCoordPair('not-a-coord').error).toMatch(/format/i)
    expect(parseCoordPair('99.0, 80.0').error).toMatch(/invalid/i)
  })

  it('flags coordinates outside India bounds', () => {
    const res = parseCoordPair('51.5074, -0.1278')
    expect(res.error).toMatch(/outside India/i)
  })
})

describe('parsePastedStops', () => {
  it('parses valid comma-separated lines with increasing times', () => {
    const rows = parsePastedStops(
      'Tambaram, 12.9249, 80.1000, 07:15\nGuindy Metro, 13.0067, 80.2206, 07:40'
    )
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      rowNumber: 1,
      name: 'Tambaram',
      latitude: 12.9249,
      longitude: 80.1,
      time: '07:15',
      errors: [],
    })
    expect(rows[1].errors).toEqual([])
  })

  it('accepts tab-separated rows without times', () => {
    const rows = parsePastedStops('Main Gate\t13.0827\t80.2707')
    expect(rows).toHaveLength(1)
    expect(rows[0].time).toBe('')
    expect(rows[0].errors).toEqual([])
  })

  it('reports bad coordinates, outside India bounds, and non-increasing times per row', () => {
    const rows = parsePastedStops(
      [
        'Good Stop, 13.0827, 80.2707, 07:30',
        'Out Of Order, 13.0900, 80.2800, 07:20',
        'Bad Coords, abc, 80.2800, 07:45',
        'Outside India, 40.7128, -74.0060, 08:00',
        'Bad Time, 13.1000, 80.2900, 25:99',
      ].join('\n')
    )
    expect(rows[0].errors).toEqual([])
    expect(rows[1].errors).toContain('Time must be later than the previous stop.')
    expect(rows[2].errors).toContain('Invalid coordinates.')
    expect(rows[3].errors).toContain('Coordinates are outside India bounds.')
    expect(rows[4].errors).toContain('Time must be in HH:mm format.')
  })

  it('returns empty array for blank input', () => {
    expect(parsePastedStops('   \n  ')).toEqual([])
  })
})
