import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthProvider } from '../context/AuthContext'
import { clearSession, setSession } from '../services/api'
import DriversPage from './DriversPage'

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

const INITIAL_DRIVERS_PAGE = {
  content: [
    {
      id: 1,
      collegeId: 3,
      email: 'rajesh@gmail.com',
      loginId: 'DRV-01',
      name: 'Rajesh Kumar',
      mustChangePassword: false,
      active: true,
    },
    {
      id: 2,
      collegeId: 3,
      email: 'suresh@gmail.com',
      loginId: 'DRV-02',
      name: 'Suresh Babu',
      mustChangePassword: false,
      active: false,
    },
  ],
  totalElements: 2,
  totalPages: 1,
  number: 0,
  size: 20,
}

function renderDrivers() {
  return render(
    <MemoryRouter initialEntries={['/drivers']}>
      <AuthProvider>
        <ToastProvider>
          <DriversPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('DriversPage', () => {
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

  it('loads paginated drivers from GET /api/v1/drivers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => INITIAL_DRIVERS_PAGE,
    })
    vi.stubGlobal('fetch', fetchMock)

    renderDrivers()

    expect(await screen.findByText('Rajesh Kumar')).toBeInTheDocument()
    expect(screen.getByText('rajesh@gmail.com')).toBeInTheDocument()
    expect(screen.getByText('Suresh Babu')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/drivers\?page=0&size=20$/),
      expect.any(Object)
    )
  })

  it('adds a new driver via POST /api/v1/drivers', async () => {
    const created = {
      id: 3,
      collegeId: 3,
      email: 'mani@gmail.com',
      loginId: 'DRV-03',
      name: 'Mani Vel',
      mustChangePassword: true,
      active: true,
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_DRIVERS_PAGE,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => created,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderDrivers()
    await screen.findByText('Rajesh Kumar')

    await user.click(screen.getByRole('button', { name: /add driver/i }))
    const dialog = screen.getByRole('dialog', { name: /add new driver/i })
    await user.type(within(dialog).getByLabelText(/full name/i), 'Mani Vel')
    await user.type(within(dialog).getByLabelText(/google account email/i), 'mani@gmail.com')
    await user.type(within(dialog).getByLabelText(/login id/i), 'DRV-03')
    await user.click(within(dialog).getByRole('button', { name: /add driver/i }))

    await waitFor(() => {
      expect(screen.getByText('Mani Vel')).toBeInTheDocument()
    })
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/drivers$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'mani@gmail.com',
          name: 'Mani Vel',
          loginId: 'DRV-03',
        }),
      })
    )
    expect(screen.getByRole('status')).toHaveTextContent(/driver Mani Vel added/i)
  })

  it('resets a driver password and reveals the temporary password once with copy button', async () => {
    const updated = { ...INITIAL_DRIVERS_PAGE.content[0], mustChangePassword: true }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_DRIVERS_PAGE,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => updated,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderDrivers()
    await screen.findByText('Rajesh Kumar')

    const resetButtons = screen.getAllByRole('button', { name: /reset password/i })
    await user.click(resetButtons[0])

    const dialog = screen.getByRole('dialog', { name: /reset password for rajesh kumar/i })
    const input = within(dialog).getByLabelText(/new temporary password/i)
    await user.clear(input)
    await user.type(input, 'TempPass123!')
    await user.click(within(dialog).getByRole('button', { name: /^reset password$/i }))

    expect(await screen.findByText('TempPass123!')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/v1\/drivers\/1\/reset-password$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ newPassword: 'TempPass123!' }),
      })
    )
  })

  it('confirms before deactivating a driver', async () => {
    const updated = { ...INITIAL_DRIVERS_PAGE.content[0], active: false }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_DRIVERS_PAGE,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => updated,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderDrivers()
    await screen.findByText('Rajesh Kumar')

    await user.click(screen.getByRole('button', { name: /^deactivate$/i }))
    const alertDialog = screen.getByRole('alertdialog', { name: /deactivate rajesh kumar\?/i })
    await user.click(within(alertDialog).getByRole('button', { name: /deactivate driver/i }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringMatching(/\/api\/v1\/drivers\/1\/active\?active=false$/),
        expect.objectContaining({ method: 'PATCH' })
      )
    })
    expect(screen.getByRole('status')).toHaveTextContent(/driver Rajesh Kumar deactivated/i)
  })
})
