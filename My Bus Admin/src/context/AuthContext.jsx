import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  clearSession,
  getSession,
  isTokenExpired,
  loginAdmin,
  setSession,
  setUnauthorizedHandler,
} from '../services/api'
import { AuthContext } from './authContextValue'

function formatDisplayName(email) {
  if (!email) return 'Transport Admin'
  const localPart = email.split('@')[0] || email
  return localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function AuthProvider({ children }) {
  const navigate = useNavigate()
  const [session, setSessionState] = useState(() => getSession())
  const [sessionNotice, setSessionNotice] = useState(null)

  const handleUnauthorized = useCallback(
    (reason = 'expired') => {
      clearSession()
      setSessionState(null)
      if (reason === 'expired') {
        setSessionNotice({
          title: 'Your session has expired',
          message: 'For security, admin sessions expire after 12 hours. Please sign in again.',
        })
      }
      navigate('/login', { replace: true })
    },
    [navigate]
  )

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized)
    return () => setUnauthorizedHandler(null)
  }, [handleUnauthorized])

  const login = useCallback(async ({ email, password }) => {
    const response = await loginAdmin({ email, password })
    const cleanEmail = email.trim().toLowerCase()
    const nextSession = {
      token: response.token,
      adminId: response.adminId,
      role: response.role,
      collegeId: response.collegeId ?? null,
      email: cleanEmail,
      displayName: formatDisplayName(cleanEmail),
    }
    setSession(nextSession)
    setSessionState(nextSession)
    setSessionNotice(null)
    return nextSession
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setSessionState(null)
    setSessionNotice(null)
    navigate('/login', { replace: true })
  }, [navigate])

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null)
  }, [])

  const isAuthenticated = Boolean(session?.token && !isTokenExpired(session.token))

  const value = useMemo(
    () => ({
      session: isAuthenticated ? session : null,
      isAuthenticated,
      login,
      logout,
      sessionNotice,
      clearSessionNotice,
    }),
    [session, isAuthenticated, login, logout, sessionNotice, clearSessionNotice]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
