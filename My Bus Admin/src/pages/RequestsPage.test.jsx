import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthContext } from '../context/authContextValue'
import * as api from '../services/api'
import RequestsPage from './RequestsPage'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    listRequests: vi.fn(),
    listAlerts: vi.fn(),
    resolveAlert: vi.fn(),
    listColleges: vi.fn(),
  }
})

function renderPage(session = { role: 'ADMIN', collegeId: 3, email: 'admin@demo.edu' }) {
  return render(
    <AuthContext.Provider value={{ session }}>
      <ToastProvider>
        <RequestsPage />
      </ToastProvider>
    </AuthContext.Provider>
  )
}

describe('RequestsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('groups requests by route & trip type, expands student list, and resolves alerts', async () => {
    const user = userEvent.setup()
    api.listRequests.mockResolvedValue([
      { id: 1, routeId: 10, routeName: 'North Loop', tripType: 'MORNING', studentName: 'Arun', regNo: 'CSE01' },
      { id: 2, routeId: 10, routeName: 'North Loop', tripType: 'MORNING', studentName: 'Bala', regNo: 'CSE02' },
    ])
    api.listAlerts.mockResolvedValue([
      { id: 77, alertType: 'BUS_NOT_RUNNING', routeId: 10, tripType: 'MORNING', alertDate: '2026-12-18', requestCount: 2 },
    ])
    api.resolveAlert.mockResolvedValue({ id: 77, resolved: true })

    renderPage()

    expect(await screen.findByText('North Loop')).toBeInTheDocument()
    expect(screen.getByText('2 students')).toBeInTheDocument()
    expect(screen.queryByText(/CSE01/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /North Loop/i }))
    expect(screen.getByText(/CSE01/)).toBeInTheDocument()
    expect(screen.getByText(/CSE02/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /resolve/i }))
    await waitFor(() => {
      expect(api.resolveAlert).toHaveBeenCalledWith(77)
    })
    expect(screen.getByText('No unresolved alerts.')).toBeInTheDocument()
  })
})
