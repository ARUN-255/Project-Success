import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthProvider } from '../context/AuthContext'
import { clearSession, setSession } from '../services/api'
import RoutesPage from './RoutesPage'

vi.mock('../components/RouteMap', () => ({
  default: () => <div data-testid="mock-route-map">Mock Map</div>,
}))

function makeJwt(expOffsetSeconds = 12 * 3600) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = btoa(
    JSON.stringify({
      sub: '7',
      role: 'ADMIN',
      collegeId: 3,
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  )
  return `${header}.${payload}.sig`
}

const ROUTES = [{ id: 1, busId: 101, name: 'R-01 Tambaram', active: true }]
const BUSES = [{ id: 101, busNumber: 'BUS-01', registrationNumber: 'TN09A1', busType: 'AC', active: true }]
const STOPS = [
  { id: 10, name: 'Tambaram', latitude: 12.9249, longitude: 80.1 },
  { id: 11, name: 'Guindy', latitude: 13.0067, longitude: 80.2206 },
]
const MORNING_STOPS = [
  { stopId: 10, stopName: 'Tambaram', latitude: 12.9249, longitude: 80.1, sequenceOrder: 1, morningTime: '07:15:00', eveningTime: '16:30:00' },
  { stopId: 11, stopName: 'Guindy', latitude: 13.0067, longitude: 80.2206, sequenceOrder: 2, morningTime: '07:45:00', eveningTime: '17:00:00' },
]

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  }
}

function renderRoutes() {
  return render(
    <MemoryRouter initialEntries={['/routes']}>
      <AuthProvider>
        <ToastProvider>
          <RoutesPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

function mockInitialFetch(extraHandler) {
  return vi.fn(async (url, init) => {
    if (extraHandler) {
      const custom = extraHandler(url, init)
      if (custom) return custom
    }
    if (String(url).includes('/api/v1/routes?')) return jsonResponse(ROUTES)
    if (String(url).includes('/api/v1/buses?')) return jsonResponse(BUSES)
    if (String(url).includes('/api/v1/routes/stops')) return jsonResponse(STOPS)
    if (String(url).includes('/api/v1/routes/1/stops')) return jsonResponse(MORNING_STOPS)
    if (String(url).includes('/api/v1/routes/1/path')) return jsonResponse({ polyline: '_p~iF~ps|U_ulLnnqC' })
    return jsonResponse({})
  })
}

describe('RoutesPage', () => {
  beforeEach(() => {
    clearSession()
    setSession({
      token: makeJwt(),
      adminId: 7,
      role: 'ADMIN',
      collegeId: 3,
      email: 'admin@demo.edu',
      displayName: 'Admin',
    })
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('saves trip stops via PUT /api/v1/routes/{id}/stops and warns about affectedStudents', async () => {
    const fetchMock = mockInitialFetch((url, init) => {
      if (String(url).includes('/api/v1/routes/1/stops') && init?.method === 'PUT') {
        return jsonResponse({
          routeId: 1,
          tripType: 'MORNING',
          stops: MORNING_STOPS,
          affectedStudents: 3,
        })
      }
      return null
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderRoutes()

    expect(await screen.findByText('R-01 Tambaram')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /edit stops/i }))
    expect(await screen.findByTestId('mock-route-map')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /save this trip/i }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/\/api\/v1\/routes\/1\/stops$/),
        expect.objectContaining({ method: 'PUT' })
      )
    })
    expect(await screen.findByRole('status')).toHaveTextContent(/3 student/i)
  })

  it('shows a clear conflict message when saving returns 409 (running trip)', async () => {
    const fetchMock = mockInitialFetch((url, init) => {
      if (String(url).includes('/api/v1/routes/1/stops') && init?.method === 'PUT') {
        return jsonResponse({ message: 'Route has a RUNNING trip.' }, 409)
      }
      return null
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderRoutes()

    await screen.findByText('R-01 Tambaram')
    await user.click(screen.getByRole('button', { name: /edit stops/i }))
    await screen.findByTestId('mock-route-map')

    await user.click(screen.getByRole('button', { name: /save this trip/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/RUNNING trip/i)
  })
})
