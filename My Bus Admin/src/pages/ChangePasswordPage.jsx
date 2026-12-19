import { useState } from 'react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Input from '../components/ui/Input'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import { resetAdminPassword } from '../services/api'

export default function ChangePasswordPage() {
  const { session, logout } = useAuth()
  const toast = useToast()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!currentPassword) {
      setError('Current password is required.')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await resetAdminPassword(session.adminId, newPassword, currentPassword)
      toast.success('Password updated. Please sign in again with your new password.')
      logout()
    } catch (err) {
      setError(err?.message || 'Could not update password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-lg flex flex-col gap-5">
      <div>
        <h1 className="font-headline text-headline-lg text-light-on-surface">Change password</h1>
        <p className="font-body text-body-md text-light-on-surface-muted">
          Updating your password signs out all existing sessions. You will need to sign in again.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="Enter current password"
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
          />
          <Input
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter new password"
          />
          {error ? (
            <p role="alert" className="text-body-sm text-error">
              {error}
            </p>
          ) : null}
          <footer className="flex justify-end gap-2">
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting ? 'Updating...' : 'Update password'}
            </Button>
          </footer>
        </form>
      </Card>
    </div>
  )
}
