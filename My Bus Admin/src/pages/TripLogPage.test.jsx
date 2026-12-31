import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthContext } from '../context/authContextValue'
import * as api from '../services/api'
import TripLogPage from './TripLogPage'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    listRoutes: vi.fn(),
    listColleges: vi.fn(),
    getTripHistory: vi.fn(),
  }
})

describe('TripLogPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listRoutes.mockResolvedValue([{ id: 1, name: 'North Loop' }])
    api.getTripHistory.mockResolvedValue({
      content: [
        {
          tripId: 101,
          routeName: 'North Loop',
          busNumber: 'D1',
          driverName: 'Demo Driver',
          tripType: 'MORNING',
          status: 'AUTO_ENDED',
          startedAt: '2026-12-18T02:00:00Z',
          endedAt: '2026-12-18T02:45:00Z',
          endedBy: 'AUTO',
          durationMinutes: 45,
        },
      ],
      totalElements: 1,
      totalPages: 1,
    })
  })

  it('renders trip history with readable endedBy label and duration', async () => {
    render(
      <ToastProvider>
        <AuthContext.Provider value={{ session: { role: 'ADMIN', collegeId: 3, email: 'admin@demo.edu' } }}>
          <TripLogPage />
        </AuthContext.Provider>
      </ToastProvider>
    )

    expect(await screen.findByRole('cell', { name: 'North Loop' })).toBeInTheDocument()
    expect(screen.getByText('45 min')).toBeInTheDocument()
    expect(screen.getByText('Auto: signal timeout')).toBeInTheDocument()
  })
})
