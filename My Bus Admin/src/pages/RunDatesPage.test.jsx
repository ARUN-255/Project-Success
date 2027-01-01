import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthContext } from '../context/authContextValue'
import * as api from '../services/api'
import RunDatesPage from './RunDatesPage'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    listRoutes: vi.fn(),
    listColleges: vi.fn(),
    getSchedules: vi.fn(),
    bulkSaveSchedules: vi.fn(),
    bulkDeleteSchedules: vi.fn(),
  }
})

function renderPage(session = { role: 'ADMIN', collegeId: 3, email: 'admin@demo.edu' }) {
  return render(
    <AuthContext.Provider value={{ session }}>
      <ToastProvider>
        <RunDatesPage />
      </ToastProvider>
    </AuthContext.Provider>
  )
}

describe('RunDatesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listRoutes.mockResolvedValue([
      { id: 10, name: 'North Loop', busNumber: 'D1', active: true },
      { id: 20, name: 'South Loop', busNumber: 'D2', active: true },
    ])
    api.getSchedules.mockResolvedValue([])
    api.bulkSaveSchedules.mockResolvedValue({ routesWritten: 2, daysWritten: 1, totalUpserts: 2 })
    api.bulkDeleteSchedules.mockResolvedValue({ routesAffected: 2, datesAffected: 1, rowsDeleted: 2 })
  })

  it('toggles a calendar day Running -> Unset and calls bulkDeleteSchedules instead of upserting Off', async () => {
    const user = userEvent.setup()
    renderPage()

    await waitFor(() => {
      expect(screen.getByText(/Multiple routes selected \(2\)/i)).toBeInTheDocument()
    })

    const today = new Date()
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const dayBtn = screen.getByTestId(`day-${key}`)

    await user.click(dayBtn)
    expect(dayBtn).toHaveAttribute('aria-label', `${key}: Running`)

    await user.click(dayBtn)
    expect(dayBtn).toHaveAttribute('aria-label', `${key}: Unset`)

    await user.click(screen.getByRole('button', { name: /save schedule/i }))

    await waitFor(() => {
      expect(api.bulkDeleteSchedules).toHaveBeenCalledWith(
        expect.objectContaining({
          routeIds: null,
          dates: [key],
        })
      )
    })
    expect(api.bulkSaveSchedules).not.toHaveBeenCalled()
    expect(await screen.findByText(/2 routes × 1 day cleared to Unset/i)).toBeInTheDocument()
  })

  it('applies Mon-Sat 30-day preset and submits 30 days', async () => {
    const user = userEvent.setup()
    api.bulkSaveSchedules.mockResolvedValue({ routesWritten: 2, daysWritten: 30, totalUpserts: 60 })
    renderPage()

    await waitFor(() => {
      expect(api.listRoutes).toHaveBeenCalled()
    })

    await user.click(screen.getByRole('button', { name: /Mon–Sat for next 30 days/i }))
    expect(screen.getByText(/30 unsaved days/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /save schedule/i }))

    await waitFor(() => {
      expect(api.bulkSaveSchedules).toHaveBeenCalledTimes(1)
    })
    const arg = api.bulkSaveSchedules.mock.calls[0][0]
    expect(arg.days).toHaveLength(30)
  })

  it('shows friendly error message when bulk save fails with 403/429/400', async () => {
    const user = userEvent.setup()
    api.bulkSaveSchedules.mockRejectedValue(new api.ApiError('Too many attempts, try again in 5 minutes.', { status: 429 }))
    renderPage()

    await waitFor(() => {
      expect(api.listRoutes).toHaveBeenCalled()
    })

    const today = new Date()
    const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    await user.click(screen.getByTestId(`day-${key}`))
    await user.click(screen.getByRole('button', { name: /save schedule/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many attempts/i)
  })
})
