import { describe, expect, it } from 'vitest'
import { toHHMM, validateTripStops } from './routeValidation'

describe('routeValidation', () => {
  it('normalizes HH:mm:ss to HH:mm', () => {
    expect(toHHMM('07:15:00')).toBe('07:15')
    expect(toHHMM('16:45')).toBe('16:45')
    expect(toHHMM('')).toBe('')
  })

  it('rejects fewer than 2 stops', () => {
    expect(validateTripStops([{ stopId: 1, stopName: 'A', time: '07:15' }])).toMatch(/at least 2 stops/i)
  })

  it('rejects duplicate stop IDs', () => {
    expect(
      validateTripStops([
        { stopId: 1, stopName: 'A', time: '07:15' },
        { stopId: 1, stopName: 'A', time: '07:30' },
      ])
    ).toMatch(/more than once/i)
  })

  it('rejects equal or decreasing times', () => {
    expect(
      validateTripStops([
        { stopId: 1, stopName: 'A', time: '07:30' },
        { stopId: 2, stopName: 'B', time: '07:30' },
      ])
    ).toMatch(/strictly increase/i)

    expect(
      validateTripStops([
        { stopId: 1, stopName: 'A', time: '07:45' },
        { stopId: 2, stopName: 'B', time: '07:30' },
      ])
    ).toMatch(/strictly increase/i)
  })

  it('accepts strictly increasing HH:mm times', () => {
    expect(
      validateTripStops([
        { stopId: 1, stopName: 'A', time: '07:15' },
        { stopId: 2, stopName: 'B', time: '07:35' },
        { stopId: 3, stopName: 'C', time: '08:00' },
      ])
    ).toBeNull()
  })
})
