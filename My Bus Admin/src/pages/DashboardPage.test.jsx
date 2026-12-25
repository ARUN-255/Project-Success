import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthContext } from '../context/authContextValue'
import * as api from '../services/api'
import DashboardPage from './DashboardPage'

vi.mock('../components/LiveFleetMap', () => ({
  default: ({ routes }) => <div data-testid="mock-live-map">Markers: {routes.filter((r) => r.latestPing).length}</div>,
}))

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getLiveDashboard: vi.fn(),
    listAlerts: vi.fn(),
    resolveAlert: vi.fn(),
    listColleges: vi.fn(),
  }
})

function renderDashboard(session = { role: 'ADMIN', collegeId: 3, email: 'admin@demo.edu' }) {
  return render(
    <AuthContext.Provider value={{ session }}>
      <ToastProvider>
        <MemoryRouter><DashboardPage /></MemoryRouter>
      </ToastProvider>
    </AuthContext.Provider>
  )
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders summary counts, fleet statuses, and resolves an alert', async () => {
    const user = userEvent.setup()
    api.getLiveDashboard.mockResolvedValue({
      generatedAt: '2026-12-18T04:00:00Z',
      date: '2026-12-18',
      summary: {
        running: 1,
        signalLost: 1,
        notStartedLate: 0,
        scheduled: 0,
        notRunningToday: 0,
        openAlerts: 1,
      },
      routes: [
        {
          routeId: 1,
          routeName: 'North Loop',
          busNumber: 'D1',
          activeTrip: { id: 10, driverName: 'Arun' },
          latestPing: { lat: 13.08, lon: 80.27, speedKmh: 35, ageSeconds: 4, stale: false },
          status: 'RUNNING',
        },
        {
          routeId: 2,
          routeName: 'South Loop',
          busNumber: 'D2',
          activeTrip: { id: 11, driverName: 'Bala' },
          latestPing: { lat: 13.05, lon: 80.25, speedKmh: 0, ageSeconds: 42, stale: true },
          status: 'SIGNAL_LOST',
        },
      ],
    })
    api.listAlerts.mockResolvedValue([
      { id: 99, alertType: 'AUTO_ENDED', routeId: 2, tripType: 'MORNING', resolved: false },
    ])
    api.resolveAlert.mockResolvedValue({ id: 99, resolved: true })

    renderDashboard()

    expect(await screen.findByText('North Loop')).toBeInTheDocument()
    expect(screen.getByText('South Loop')).toBeInTheDocument()
    expect(screen.getByText('35 km/h')).toBeInTheDocument()
    expect(screen.getByText('last seen 4 s ago')).toBeInTheDocument()
    expect(screen.getByTestId('mock-live-map')).toHaveTextContent('Markers: 2')

    await user.click(screen.getByRole('button', { name: /resolve/i }))
    await waitFor(() => {
      expect(api.resolveAlert).toHaveBeenCalledWith(99)
    })
    expect(screen.getByText('No unresolved alerts.')).toBeInTheDocument()
  })

  it('shows empty state when no routes exist', async () => {
    api.getLiveDashboard.mockResolvedValue({
      summary: { running: 0, signalLost: 0, notStartedLate: 0, scheduled: 0, notRunningToday: 0, openAlerts: 0 },
      routes: [],
    })
    api.listAlerts.mockResolvedValue([])

    renderDashboard()

    expect(await screen.findByText('No active routes match this filter.')).toBeInTheDocument()
    expect(screen.getByText('No unresolved alerts.')).toBeInTheDocument()
  })
})
