import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthProvider } from '../context/AuthContext'
import { clearSession, setSession } from '../services/api'
import BusesPage from './BusesPage'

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

const INITIAL_BUSES = [
  {
    id: 101,
    collegeId: 3,
    busNumber: 'BUS-04',
    registrationNumber: 'TN-09-CB-4104',
    busType: 'AC',
    photoUrl: null,
    active: true,
  },
  {
    id: 102,
    collegeId: 3,
    busNumber: 'BUS-18',
    registrationNumber: 'TN-09-CB-4172',
    busType: 'NON_AC',
    photoUrl: null,
    active: false,
  },
]

function renderBuses() {
  return render(
    <MemoryRouter initialEntries={['/buses']}>
      <AuthProvider>
        <ToastProvider>
          <BusesPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('BusesPage', () => {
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

  it('lists buses from GET /api/v1/buses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => INITIAL_BUSES,
    })
    vi.stubGlobal('fetch', fetchMock)

    renderBuses()

    expect(await screen.findByText('BUS-04')).toBeInTheDocument()
    expect(screen.getByText('TN-09-CB-4104')).toBeInTheDocument()
    expect(screen.getByText('BUS-18')).toBeInTheDocument()
    expect(screen.getByText('TN-09-CB-4172')).toBeInTheDocument()
    expect(screen.getByText(/2 college buses in fleet/i)).toBeInTheDocument()

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/buses\?includeInactive=true$/),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: expect.stringMatching(/^Bearer /),
        }),
      })
    )
  })

  it('adds a new bus via POST /api/v1/buses and shows a toast', async () => {
    const newBus = {
      id: 103,
      collegeId: 3,
      busNumber: 'BUS-23',
      registrationNumber: 'TN-09-CB-4210',
      busType: 'AC',
      photoUrl: null,
      active: true,
    }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_BUSES,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => newBus,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderBuses()

    await screen.findByText('BUS-04')
    await user.click(screen.getByRole('button', { name: /add bus/i }))

    const dialog = screen.getByRole('dialog', { name: /add new bus/i })
    await user.type(within(dialog).getByLabelText(/bus number/i), 'BUS-23')
    await user.selectOptions(within(dialog).getByLabelText(/bus type/i), 'AC')
    await user.type(within(dialog).getByLabelText(/registration number/i), 'TN-09-CB-4210')
    await user.click(within(dialog).getByRole('button', { name: /add bus/i }))

    await waitFor(() => {
      expect(screen.getByText('BUS-23')).toBeInTheDocument()
    })

    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/buses$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          busNumber: 'BUS-23',
          registrationNumber: 'TN-09-CB-4210',
          busType: 'AC',
        }),
      })
    )
    expect(screen.getByRole('status')).toHaveTextContent(/bus BUS-23 added to fleet/i)
  })

  it('confirms before deactivating a bus via PATCH /api/v1/buses/{id}/active', async () => {
    const updatedBus = { ...INITIAL_BUSES[0], active: false }

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_BUSES,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => updatedBus,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderBuses()

    await screen.findByText('BUS-04')
    await user.click(screen.getByRole('button', { name: /^deactivate$/i }))

    const alertDialog = screen.getByRole('alertdialog', { name: /deactivate bus-04\?/i })
    await user.click(within(alertDialog).getByRole('button', { name: /deactivate bus/i }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringMatching(/\/api\/v1\/buses\/101\/active\?active=false$/),
        expect.objectContaining({ method: 'PATCH' })
      )
    })

    expect(screen.getByRole('status')).toHaveTextContent(/bus BUS-04 deactivated/i)
  })
})
