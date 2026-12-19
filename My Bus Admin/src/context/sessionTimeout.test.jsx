import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './AuthContext'
import LoginPage from '../pages/LoginPage'
import { apiRequest, clearSession, getSession, setSession } from '../services/api'
import { useEffect } from 'react'

function TriggerAuthorizedCall() {
  useEffect(() => {
    apiRequest('/api/v1/buses').catch(() => {})
  }, [])
  return <div>Protected Page</div>
}

function makeJwt() {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = btoa(
    JSON.stringify({ sub: '1', role: 'ADMIN', collegeId: 1, exp: Math.floor(Date.now() / 1000) + 3600 })
  )
  return `${header}.${payload}.sig`
}

describe('Admin 401 session handling', () => {
  beforeEach(() => {
    clearSession()
    setSession({
      token: makeJwt(),
      adminId: 1,
      role: 'ADMIN',
      collegeId: 1,
      email: 'admin@demo.edu',
      displayName: 'Admin',
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearSession()
  })

  it('clears session and redirects to login with session-ended message on 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ message: 'Session revoked' }),
      }))
    )

    render(
      <MemoryRouter initialEntries={['/buses']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/buses" element={<TriggerAuthorizedCall />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    )

    expect(await screen.findByText(/Your session ended, please sign in again/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(getSession()).toBeNull()
    })
  })
})
