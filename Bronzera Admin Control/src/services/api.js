const SESSION_KEY = 'bronzera_owner_session'

export class ApiError extends Error {
  constructor(message, { status = 0, data = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

export function getApiBaseUrl() {
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
}

export function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token || parsed.role !== 'OWNER') return null
    return parsed
  } catch {
    return null
  }
}

export function setSession(session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const session = getSession()
    if (!session?.token) throw new ApiError('Please sign in as an owner.', { status: 401 })
    headers.Authorization = `Bearer ${session.token}`
  }

  let response
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('Unable to reach server. Check your connection.', { status: 0 })
  }

  let data = null
  const contentType = response.headers?.get?.('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const msg = typeof data?.message === 'string' && data.message.trim()
      ? data.message.trim()
      : `Request failed (${response.status})`
    if (response.status === 401 && auth) clearSession()
    throw new ApiError(msg, { status: response.status, data })
  }

  return data
}

export const loginOwner = ({ email, password }) =>
  apiRequest('/api/v1/auth/admin/login', {
    method: 'POST',
    body: { email: email.trim(), password },
    auth: false,
  })

export const getOwnerDashboard = () => apiRequest('/api/v1/owner/dashboard')

export const listColleges = () => apiRequest('/api/v1/colleges', { auth: false })
export const createCollege = (body) => apiRequest('/api/v1/colleges', { method: 'POST', body })
export const updateCollege = (id, body) => apiRequest(`/api/v1/colleges/${id}`, { method: 'PATCH', body })
export const setCollegeActive = (id, active) =>
  apiRequest(`/api/v1/colleges/${id}/active?active=${Boolean(active)}`, { method: 'PATCH' })

export const listAdmins = (collegeId) =>
  apiRequest(`/api/v1/admins${collegeId ? `?collegeId=${encodeURIComponent(collegeId)}` : ''}`)
export const createAdmin = (body) => apiRequest('/api/v1/admins', { method: 'POST', body })
export const setAdminActive = (id, active) =>
  apiRequest(`/api/v1/admins/${id}/active?active=${Boolean(active)}`, { method: 'PATCH' })
export const resetAdminPassword = (id, newPassword) =>
  apiRequest(`/api/v1/admins/${id}/reset-password`, {
    method: 'POST',
    body: { newPassword },
  })

export const listInviteCodes = () => apiRequest('/api/v1/owner/invite-codes')
export const generateInviteCode = (expiresInDays = 7) =>
  apiRequest(`/api/v1/owner/invite-codes?expiresInDays=${expiresInDays}`, { method: 'POST' })
export const listAccessRequests = (status = '') =>
  apiRequest(`/api/v1/owner/access-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`)
export const approveAccessRequest = (id) =>
  apiRequest(`/api/v1/owner/access-requests/${id}/approve`, { method: 'POST' })
export const denyAccessRequest = (id) =>
  apiRequest(`/api/v1/owner/access-requests/${id}/deny`, { method: 'POST' })

export const listAuditLog = ({ adminId, from, to, page = 0, size = 30 } = {}) => {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (adminId) params.set('adminId', String(adminId))
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiRequest(`/api/v1/audit-log?${params.toString()}`)
}

// Cross-college operational reads (reusing existing endpoints with collegeId)
export const listBuses = (collegeId) =>
  apiRequest(`/api/v1/buses?includeInactive=true${collegeId ? `&collegeId=${collegeId}` : ''}`)
export const listDrivers = (collegeId) =>
  apiRequest(`/api/v1/drivers?page=0&size=50${collegeId ? `&collegeId=${collegeId}` : ''}`)
export const listStudents = (collegeId, q = '') => {
  const params = new URLSearchParams({ page: '0', size: '50' })
  if (collegeId) params.set('collegeId', String(collegeId))
  if (q.trim()) params.set('q', q.trim())
  return apiRequest(`/api/v1/students?${params.toString()}`)
}
export const listRoutes = (collegeId) =>
  apiRequest(`/api/v1/routes?includeInactive=true${collegeId ? `&collegeId=${collegeId}` : ''}`)
export const listRequests = (collegeId) =>
  apiRequest(`/api/v1/requests${collegeId ? `?collegeId=${collegeId}` : ''}`)
export const listTrips = (collegeId) =>
  apiRequest(`/api/v1/trips/history?page=0&size=30${collegeId ? `&collegeId=${collegeId}` : ''}`)
export const listAnnouncements = (collegeId) =>
  apiRequest(`/api/v1/announcements?page=0&size=30${collegeId ? `&collegeId=${collegeId}` : ''}`)
export const listBugReports = () => apiRequest('/api/v1/bug-reports?page=0&size=50')
