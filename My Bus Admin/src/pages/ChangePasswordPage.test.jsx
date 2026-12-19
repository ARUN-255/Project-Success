import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ChangePasswordPage from './ChangePasswordPage'

const mockLogout = vi.fn()
const mockToastSuccess = vi.fn()
const mockResetAdminPassword = vi.fn()

vi.mock('../context/authContextValue', () => ({
  useAuth: () => ({
    session: { adminId: 7, role: 'ADMIN' },
    logout: mockLogout,
  }),
}))

vi.mock('../components/ui/toastContextValue', () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: vi.fn(),
  }),
}))

vi.mock('../services/api', () => ({
  resetAdminPassword: (...args) => mockResetAdminPassword(...args),
}))

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires current password before calling backend', async () => {
    render(<ChangePasswordPage />)
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is required.')
    expect(mockResetAdminPassword).not.toHaveBeenCalled()
  })

  it('shows backend error message when current password is wrong', async () => {
    mockResetAdminPassword.mockRejectedValueOnce(new Error('Current password is incorrect'))

    render(<ChangePasswordPage />)
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'WrongPass!' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Current password is incorrect')
    expect(mockResetAdminPassword).toHaveBeenCalledWith(7, 'NewStrongPass123!', 'WrongPass!')
    expect(mockLogout).not.toHaveBeenCalled()
  })

  it('submits current and new password and logs out on success', async () => {
    mockResetAdminPassword.mockResolvedValueOnce({ id: 7 })

    render(<ChangePasswordPage />)
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'AdminPass123!' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewStrongPass123!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }))

    await waitFor(() => {
      expect(mockResetAdminPassword).toHaveBeenCalledWith(7, 'NewStrongPass123!', 'AdminPass123!')
      expect(mockToastSuccess).toHaveBeenCalled()
      expect(mockLogout).toHaveBeenCalled()
    })
  })
})
