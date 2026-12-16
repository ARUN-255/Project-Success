import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthProvider } from '../context/AuthContext'
import { clearSession } from '../services/api'
import LoginPage from './LoginPage'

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

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/buses" element={<div>Buses destination</div>} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    clearSession()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('logs in successfully, stores JWT in sessionStorage (not localStorage), and redirects to /buses', async () => {
    const token = makeJwt()
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        token,
        adminId: 7,
        role: 'ADMIN',
        collegeId: 3,
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText(/admin email/i), 'admin@demo.edu')
    await user.type(screen.getByLabelText(/password/i), 'super-secret-pass')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    await waitFor(() => {
      expect(screen.getByText('Buses destination')).toBeInTheDocument()
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, options] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/v1\/auth\/admin\/login$/)
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({
      email: 'admin@demo.edu',
      password: 'super-secret-pass',
    })

    const stored = JSON.parse(sessionStorage.getItem('mybus_admin_session'))
    expect(stored.token).toBe(token)
    expect(localStorage.length).toBe(0)
  })

  it('shows a friendly error on wrong password (401)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ message: 'Invalid credentials' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText(/admin email/i), 'admin@demo.edu')
    await user.type(screen.getByLabelText(/password/i), 'wrong-pass')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/invalid email or password/i)
    expect(sessionStorage.getItem('mybus_admin_session')).toBeNull()
  })

  it('shows Retry-After minutes on 429 rate limit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers({
        'content-type': 'application/json',
        'Retry-After': '300',
      }),
      json: async () => ({ message: 'Too many login attempts' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText(/admin email/i), 'admin@demo.edu')
    await user.type(screen.getByLabelText(/password/i), 'wrong-pass')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/too many attempts, try again in 5 minutes/i)
  })
})
