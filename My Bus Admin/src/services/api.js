const SESSION_STORAGE_KEY = 'mybus_admin_session'

let inMemorySession = null
let unauthorizedHandler = null

export class ApiError extends Error {
  constructor(message, { status = 0, retryAfterMinutes = null, data = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.retryAfterMinutes = retryAfterMinutes
    this.data = data
  }
}

export function getApiBaseUrl() {
  return (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
}

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const json = atob(padded)
    return JSON.parse(json)
  } catch {
    return null
  }
}

export function isTokenExpired(token, nowMs = Date.now()) {
  const payload = parseJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false
  return payload.exp * 1000 <= nowMs
}

export function getSession() {
  if (inMemorySession) {
    if (isTokenExpired(inMemorySession.token)) {
      clearSession()
      return null
    }
    return inMemorySession
  }

  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token || isTokenExpired(parsed.token)) {
      clearSession()
      return null
    }
    inMemorySession = parsed
    return inMemorySession
  } catch {
    clearSession()
    return null
  }
}

export function setSession(session) {
  inMemorySession = session
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota errors; in-memory session remains active.
  }
}

export function clearSession() {
  inMemorySession = null
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

function parseRetryAfterMinutes(headers) {
  if (!headers || typeof headers.get !== 'function') return null
  const raw = headers.get('Retry-After') || headers.get('retry-after')
  if (!raw) return null
  const seconds = Number(raw)
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return Math.max(1, Math.ceil(seconds / 60))
}

function buildFriendlyError(status, data, headers, { isLogin = false } = {}) {
  const serverMessage = typeof data?.message === 'string' && data.message.trim() ? data.message.trim() : null

  if (status === 429) {
    const minutes = parseRetryAfterMinutes(headers)
    if (minutes !== null) {
      return new ApiError(
        `Too many attempts, try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
        { status, retryAfterMinutes: minutes, data }
      )
    }
    return new ApiError(serverMessage || 'Too many attempts, try again in a few minutes.', { status, data })
  }

  if (status === 401) {
    if (isLogin) {
      return new ApiError('Invalid email or password.', { status, data })
    }
    return new ApiError('Your session has expired. Please sign in again.', { status, data })
  }

  if (status === 403) {
    return new ApiError(serverMessage || 'You do not have permission to perform this action.', { status, data })
  }

  return new ApiError(serverMessage || `Request failed (${status || 'network error'}).`, { status, data })
}

export async function apiRequest(path, { method = 'GET', body, auth = true } = {}) {
  const baseUrl = getApiBaseUrl()
  const url = `${baseUrl}${path}`
  const headers = {}

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json'
  }

  if (auth) {
    const session = getSession()
    if (!session?.token || isTokenExpired(session.token)) {
      clearSession()
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler('expired')
      }
      throw new ApiError('Your session has expired. Please sign in again.', { status: 401 })
    }
    headers.Authorization = `Bearer ${session.token}`
  }

  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    })
  } catch {
    throw new ApiError('Unable to reach the server. Check your connection and try again.', { status: 0 })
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
    const isLogin = path === '/api/v1/auth/admin/login'
    if (response.status === 401 && auth && !isLogin) {
      clearSession()
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler('expired')
      }
    }
    throw buildFriendlyError(response.status, data, response.headers, { isLogin })
  }

  return data
}

export async function loginAdmin({ email, password }) {
  return apiRequest('/api/v1/auth/admin/login', {
    method: 'POST',
    body: { email: email.trim(), password },
    auth: false,
  })
}

export async function listColleges() {
  return apiRequest('/api/v1/colleges', { auth: false })
}

export async function listBuses({ includeInactive = true, collegeId } = {}) {
  const params = new URLSearchParams()
  params.set('includeInactive', String(includeInactive))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/buses?${params.toString()}`)
}

export async function createBus({ collegeId, busNumber, registrationNumber, busType, photoUrl }) {
  const payload = {
    busNumber: busNumber.trim(),
    registrationNumber: registrationNumber.trim(),
    busType,
  }
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    payload.collegeId = Number(collegeId)
  }
  if (photoUrl && photoUrl.trim()) {
    payload.photoUrl = photoUrl.trim()
  }
  return apiRequest('/api/v1/buses', {
    method: 'POST',
    body: payload,
  })
}

export async function setBusActive(id, active) {
  const params = new URLSearchParams({ active: String(Boolean(active)) })
  return apiRequest(`/api/v1/buses/${id}/active?${params.toString()}`, {
    method: 'PATCH',
  })
}

// --- Drivers ---

export async function listDrivers({ collegeId, page = 0, size = 20 } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('size', String(size))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/drivers?${params.toString()}`)
}

export async function createDriver({ collegeId, email, name, loginId, password, dob }) {
  const payload = {
    email: email.trim(),
    name: name.trim(),
  }
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    payload.collegeId = Number(collegeId)
  }
  if (loginId && loginId.trim()) {
    payload.loginId = loginId.trim()
  }
  if (password && password.trim()) {
    payload.password = password
  }
  if (dob && dob.trim()) {
    payload.dob = dob.trim()
  }
  return apiRequest('/api/v1/drivers', {
    method: 'POST',
    body: payload,
  })
}

export async function resetDriverPassword(id, newPassword) {
  return apiRequest(`/api/v1/drivers/${id}/reset-password`, {
    method: 'POST',
    body: { newPassword },
  })
}

export async function setDriverActive(id, active) {
  const params = new URLSearchParams({ active: String(Boolean(active)) })
  return apiRequest(`/api/v1/drivers/${id}/active?${params.toString()}`, {
    method: 'PATCH',
  })
}

// --- Students ---

export async function listStudents({ collegeId, department, q, page = 0, size = 20 } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('size', String(size))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  if (department && department.trim()) {
    params.set('department', department.trim())
  }
  if (q && q.trim()) {
    params.set('q', q.trim())
  }
  return apiRequest(`/api/v1/students?${params.toString()}`)
}

export async function createStudent({ collegeId, regNo, name, collegeEmail, address, department, year, dob }) {
  const payload = {
    regNo: regNo.trim(),
    name: name.trim(),
    collegeEmail: (collegeEmail || '').trim(),
    department: department.trim(),
    year: Number(year),
    dob: dob.trim(),
  }
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    payload.collegeId = Number(collegeId)
  }
  if (address && address.trim()) {
    payload.address = address.trim()
  }
  return apiRequest('/api/v1/students', {
    method: 'POST',
    body: payload,
  })
}

export async function uploadStudentsCsv(file, { collegeId, dryRun = false } = {}) {
  const formData = new FormData()
  formData.append('file', file)
  const params = new URLSearchParams()
  params.set('dryRun', String(Boolean(dryRun)))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/students/upload?${params.toString()}`, {
    method: 'POST',
    body: formData,
  })
}

export async function setStudentActive(id, active) {
  const params = new URLSearchParams({ active: String(Boolean(active)) })
  return apiRequest(`/api/v1/students/${id}/active?${params.toString()}`, {
    method: 'PATCH',
  })
}

export async function resetStudentRegistration(id) {
  return apiRequest(`/api/v1/students/${id}/reset`, {
    method: 'POST',
  })
}

export async function setStudentShareLocation(id, allowed) {
  const params = new URLSearchParams({ allowed: String(Boolean(allowed)) })
  return apiRequest(`/api/v1/students/${id}/share-location?${params.toString()}`, {
    method: 'PATCH',
  })
}

export async function getStudentRoutePref(id) {
  return apiRequest(`/api/v1/students/${id}/route-pref`)
}

// --- Routes, Stops & Paths ---

export async function listRoutes({ includeInactive = true, collegeId } = {}) {
  const params = new URLSearchParams()
  params.set('includeInactive', String(Boolean(includeInactive)))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/routes?${params.toString()}`)
}

export async function createRoute({ busId, name, stops }) {
  return apiRequest('/api/v1/routes', {
    method: 'POST',
    body: {
      busId: Number(busId),
      name: name.trim(),
      stops,
    },
  })
}

export async function updateRoute(routeId, { name, active }) {
  const body = {}
  if (name !== undefined) body.name = name.trim()
  if (active !== undefined) body.active = Boolean(active)
  return apiRequest(`/api/v1/routes/${routeId}`, {
    method: 'PATCH',
    body,
  })
}

export async function getRouteStops(routeId, tripType = 'MORNING') {
  const params = new URLSearchParams({ trip: tripType })
  return apiRequest(`/api/v1/routes/${routeId}/stops?${params.toString()}`)
}

export async function replaceRouteStops(routeId, { tripType, stops, regeneratePath = false }) {
  const params = new URLSearchParams()
  if (regeneratePath) params.set('regeneratePath', 'true')
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/routes/${routeId}/stops${qs}`, {
    method: 'PUT',
    body: {
      tripType,
      stops: stops.map((s) => ({
        stopId: Number(s.stopId),
        time: s.time,
      })),
    },
  })
}

export async function getRoutePath(routeId, tripType = 'MORNING') {
  const params = new URLSearchParams({ trip: tripType })
  return apiRequest(`/api/v1/routes/${routeId}/path?${params.toString()}`)
}

export async function generateRoutePath(routeId, trip = 'BOTH') {
  const params = new URLSearchParams({ trip })
  return apiRequest(`/api/v1/admin/routes/${routeId}/path/generate?${params.toString()}`, {
    method: 'POST',
  })
}

export async function listCollegeStops({ collegeId } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/routes/stops${qs}`)
}

export async function createStop({ collegeId, name, latitude, longitude }) {
  const body = {
    name: name.trim(),
    latitude: Number(latitude),
    longitude: Number(longitude),
  }
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    body.collegeId = Number(collegeId)
  }
  return apiRequest('/api/v1/routes/stops', {
    method: 'POST',
    body,
  })
}

export async function updateStop(stopId, { name, latitude, longitude }) {
  const body = {}
  if (name !== undefined) body.name = name.trim()
  if (latitude !== undefined) body.latitude = Number(latitude)
  if (longitude !== undefined) body.longitude = Number(longitude)
  return apiRequest(`/api/v1/routes/stops/${stopId}`, {
    method: 'PATCH',
    body,
  })
}

export async function deleteStop(stopId) {
  return apiRequest(`/api/v1/routes/stops/${stopId}`, {
    method: 'DELETE',
  })
}

// --- Schedules (Run Dates) ---

export async function getSchedules({ routeId, from, to }) {
  const params = new URLSearchParams({
    routeId: String(routeId),
    start: from,
    end: to,
  })
  return apiRequest(`/api/v1/schedules?${params.toString()}`)
}

export async function bulkSaveSchedules({ collegeId, routeIds, days }) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/schedules/bulk${qs}`, {
    method: 'POST',
    body: {
      routeIds: routeIds === null ? null : routeIds.map((id) => Number(id)),
      days,
    },
  })
}

export async function bulkDeleteSchedules({ collegeId, routeIds, dates }) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/schedules/bulk-delete${qs}`, {
    method: 'POST',
    body: {
      routeIds: routeIds === null ? null : routeIds.map((id) => Number(id)),
      dates,
    },
  })
}

// --- Dashboard Live ---

export async function getLiveDashboard({ collegeId } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/dashboard/live${qs}`)
}

// --- Requests & Alerts ---

export async function listRequests({ collegeId, date } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  if (date) {
    params.set('date', date)
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/requests${qs}`)
}

export async function listAlerts({ collegeId } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  const qs = params.toString() ? `?${params.toString()}` : ''
  return apiRequest(`/api/v1/requests/alerts${qs}`)
}

export async function resolveAlert(id) {
  return apiRequest(`/api/v1/requests/alerts/${id}/resolve`, {
    method: 'PATCH',
  })
}

// --- Trip History ---

export async function getTripHistory({ collegeId, routeId, from, to, page = 0, size = 20 } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('size', String(size))
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  if (routeId !== undefined && routeId !== null && routeId !== '') {
    params.set('routeId', String(routeId))
  }
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiRequest(`/api/v1/trips/history?${params.toString()}`)
}

// --- Bug Reports (OWNER only) ---

export async function listBugReports({ page = 0, size = 50 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  })
  return apiRequest(`/api/v1/bug-reports?${params.toString()}`)
}

export async function resetAdminPassword(adminId, newPassword, currentPassword) {
  const body = currentPassword !== undefined ? { newPassword, currentPassword } : { newPassword }
  return apiRequest(`/api/v1/admins/${adminId}/reset-password`, {
    method: 'POST',
    body,
  })
}

// --- Announcements ---

export async function listAnnouncements({ collegeId, routeId, page = 0, size = 20 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  })
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  if (routeId !== undefined && routeId !== null && routeId !== '') {
    params.set('routeId', String(routeId))
  }
  return apiRequest(`/api/v1/announcements?${params.toString()}`)
}

export async function getAnnouncementRecipientCount({ collegeId, routeId } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  if (routeId !== undefined && routeId !== null && routeId !== '') {
    params.set('routeId', String(routeId))
  }
  const qs = params.toString()
  return apiRequest(`/api/v1/announcements/recipient-count${qs ? `?${qs}` : ''}`)
}

export async function createAnnouncement(payload) {
  return apiRequest('/api/v1/announcements', {
    method: 'POST',
    body: payload,
  })
}

export async function deleteAnnouncement(id) {
  return apiRequest(`/api/v1/announcements/${id}`, {
    method: 'DELETE',
  })
}

export async function importBusesCsv(file, { collegeId, dryRun = true } = {}) {
  const formData = new FormData()
  formData.append('file', file)
  const params = new URLSearchParams({ dryRun: String(Boolean(dryRun)) })
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/buses/import?${params.toString()}`, {
    method: 'POST',
    body: formData,
  })
}

export async function importDriversCsv(file, { collegeId, dryRun = true } = {}) {
  const formData = new FormData()
  formData.append('file', file)
  const params = new URLSearchParams({ dryRun: String(Boolean(dryRun)) })
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') {
    params.set('collegeId', String(collegeId))
  }
  return apiRequest(`/api/v1/drivers/import?${params.toString()}`, {
    method: 'POST',
    body: formData,
  })
}

// --- Audit Log (OWNER only) ---

export async function listAuditLog({ adminId, from, to, page = 0, size = 30 } = {}) {
  const params = new URLSearchParams()
  params.set('page', String(page))
  params.set('size', String(size))
  if (adminId !== undefined && adminId !== null && adminId !== '') {
    params.set('adminId', String(adminId))
  }
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  return apiRequest(`/api/v1/audit-log?${params.toString()}`)
}

// --- CSV Exports (authenticated fetch + Blob) ---

async function downloadCsv(path, filename) {
  const baseUrl = getApiBaseUrl()
  const session = getSession()
  if (!session?.token || isTokenExpired(session.token)) {
    clearSession()
    if (typeof unauthorizedHandler === 'function') {
      unauthorizedHandler('expired')
    }
    throw new ApiError('Your session has expired. Please sign in again.', { status: 401 })
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${session.token}` },
  })
  if (!response.ok) {
    throw buildFriendlyError(response.status, null, response.headers)
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function exportTripsCsv({ collegeId, routeId, from, to } = {}) {
  const params = new URLSearchParams()
  if (collegeId !== undefined && collegeId !== null && collegeId !== '') params.set('collegeId', String(collegeId))
  if (routeId !== undefined && routeId !== null && routeId !== '') params.set('routeId', String(routeId))
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const qs = params.toString()
  return downloadCsv(`/api/v1/trips/history/export${qs ? `?${qs}` : ''}`, 'trips-history.csv')
}

function escapeCsvCell(value) {
  if (value === undefined || value === null) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function triggerCsvDownload(filename, headers, rows) {
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function exportStudentsCsv({ collegeId, department, q } = {}) {
  const allRows = []
  let page = 0
  let hasMore = true
  while (hasMore) {
    const res = await listStudents({ collegeId, department, q, page, size: 200 })
    const content = Array.isArray(res) ? res : (res?.content || [])
    allRows.push(...content)
    if (Array.isArray(res) || content.length < 200 || (typeof res?.totalPages === 'number' && page + 1 >= res.totalPages)) {
      hasMore = false
    } else {
      page += 1
    }
  }
  const headers = ['id', 'college_id', 'reg_no', 'name', 'department', 'year', 'college_email', 'share_location_allowed', 'active']
  const rows = allRows.map((row) => [
    row.id,
    row.collegeId,
    row.regNo,
    row.name,
    row.department,
    row.year,
    row.collegeEmail,
    row.shareLocationAllowed,
    row.active,
  ])
  triggerCsvDownload('students.csv', headers, rows)
}

export async function exportDriversCsv({ collegeId } = {}) {
  const allRows = []
  let page = 0
  let hasMore = true
  while (hasMore) {
    const res = await listDrivers({ collegeId, page, size: 200 })
    const content = Array.isArray(res) ? res : (res?.content || [])
    allRows.push(...content)
    if (Array.isArray(res) || content.length < 200 || (typeof res?.totalPages === 'number' && page + 1 >= res.totalPages)) {
      hasMore = false
    } else {
      page += 1
    }
  }
  const headers = ['id', 'college_id', 'name', 'email', 'login_id', 'active']
  const rows = allRows.map((row) => [
    row.id,
    row.collegeId,
    row.name,
    row.email,
    row.loginId,
    row.active,
  ])
  triggerCsvDownload('drivers.csv', headers, rows)
}
