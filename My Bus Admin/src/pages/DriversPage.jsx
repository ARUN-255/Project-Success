import { useCallback, useEffect, useMemo, useState } from 'react'
import DataTable from '../components/DataTable'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Input from '../components/ui/Input'
import CsvImportModal from '../components/CsvImportModal'
import Modal from '../components/ui/Modal'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import {
  createDriver,
  importDriversCsv,
  listColleges,
  listDrivers,
  resetDriverPassword,
  setDriverActive,
  exportDriversCsv,
} from '../services/api'

const PAGE_SIZE = 20

const INITIAL_FORM = {
  name: '',
  email: '',
  loginId: '',
  password: '',
  dob: '',
  collegeId: '',
}

function generateTempPassword() {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Secure password generator unavailable in this browser. Please enter a password manually.')
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$'
  let out = ''
  const array = new Uint32Array(12)
  crypto.getRandomValues(array)
  for (let i = 0; i < array.length; i += 1) {
    out += chars[array[i] % chars.length]
  }
  return out
}

export default function DriversPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(
    session?.collegeId ? String(session.collegeId) : ''
  )

  const [drivers, setDrivers] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [searchQuery, setSearchQuery] = useState('')

  const [addOpen, setAddOpen] = useState(false)
  const [csvOpen, setCsvOpen] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formErrors, setFormErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const [resetTarget, setResetTarget] = useState(null)
  const [resetPasswordInput, setResetPasswordInput] = useState('')
  const [resetPasswordError, setResetPasswordError] = useState('')
  const [resetSubmitting, setResetSubmitting] = useState(false)
  const [revealedPassword, setRevealedPassword] = useState(null)

  const [confirmDriver, setConfirmDriver] = useState(null)
  const [togglingId, setTogglingId] = useState(null)

  useEffect(() => {
    if (!isOwnerWithoutCollege) return undefined
    let cancelled = false
    listColleges()
      .then((items) => {
        if (cancelled || !Array.isArray(items)) return
        setColleges(items)
        if (items.length > 0) {
          setSelectedCollegeId((prev) => prev || String(items[0].id))
        }
      })
      .catch(() => {
        // Handled if no college is available when fetching drivers
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege])

  useEffect(() => {
    if (isOwnerWithoutCollege && !selectedCollegeId) {
      return undefined
    }
    let cancelled = false
    listDrivers({
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
      page,
      size: PAGE_SIZE,
    })
      .then((data) => {
        if (cancelled) return
        const content = Array.isArray(data?.content) ? data.content : Array.isArray(data) ? data : []
        setDrivers(content)
        setTotalPages(typeof data?.totalPages === 'number' ? data.totalPages : content.length > 0 ? 1 : 0)
        setTotalElements(typeof data?.totalElements === 'number' ? data.totalElements : content.length)
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load drivers.')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, page, reloadTick])

  const retryLoadDrivers = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadTick((n) => n + 1)
  }, [])

  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return drivers
    return drivers.filter(
      (d) =>
        d.name?.toLowerCase().includes(q) ||
        d.email?.toLowerCase().includes(q) ||
        d.loginId?.toLowerCase().includes(q)
    )
  }, [drivers, searchQuery])

  const openAddModal = () => {
    setForm({
      ...INITIAL_FORM,
      collegeId: selectedCollegeId || '',
    })
    setFormErrors({})
    setAddOpen(true)
  }

  const validateForm = () => {
    const errors = {}
    const name = form.name.trim()
    const email = form.email.trim()
    const loginId = form.loginId.trim()

    if (!name) {
      errors.name = 'Driver name is required.'
    } else if (name.length > 200) {
      errors.name = 'Name must be 200 characters or fewer.'
    }

    if (!email) {
      errors.email = 'Google account email is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Enter a valid email address.'
    } else if (email.length > 255) {
      errors.email = 'Email must be 255 characters or fewer.'
    }

    if (loginId && loginId.length > 50) {
      errors.loginId = 'Login ID must be 50 characters or fewer.'
    }

    if (form.password && form.password.length < 8) {
      errors.password = 'Password must be at least 8 characters.'
    }

    if (isOwnerWithoutCollege && !form.collegeId && !selectedCollegeId) {
      errors.collegeId = 'College is required.'
    }

    return errors
  }

  const handleAddDriver = async (event) => {
    event.preventDefault()
    const errors = validateForm()
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const created = await createDriver({
        collegeId: isOwnerWithoutCollege ? form.collegeId || selectedCollegeId : undefined,
        name: form.name,
        email: form.email,
        loginId: form.loginId,
        password: form.password,
        dob: form.dob,
      })
      setDrivers((prev) => [created, ...prev])
      setTotalElements((n) => n + 1)
      setAddOpen(false)
      toast.success(`Driver ${created.name} added.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to add driver.')
    } finally {
      setSubmitting(false)
    }
  }

  const openResetModal = (driver) => {
    setResetTarget(driver)
    try {
      setResetPasswordInput(generateTempPassword())
    } catch (err) {
      toast.error(err.message)
      setResetPasswordInput('')
    }
    setResetPasswordError('')
    setRevealedPassword(null)
  }

  const closeResetModal = () => {
    setResetTarget(null)
    setResetPasswordInput('')
    setResetPasswordError('')
    setRevealedPassword(null)
  }

  const handleResetPassword = async (event) => {
    event.preventDefault()
    if (!resetTarget) return
    if (!resetPasswordInput || resetPasswordInput.length < 8) {
      setResetPasswordError('Password must be at least 8 characters.')
      return
    }
    if (resetPasswordInput.length > 100) {
      setResetPasswordError('Password must be 100 characters or fewer.')
      return
    }

    setResetSubmitting(true)
    setResetPasswordError('')
    try {
      const updated = await resetDriverPassword(resetTarget.id, resetPasswordInput)
      setDrivers((prev) => prev.map((item) => (item.id === resetTarget.id ? updated : item)))
      setRevealedPassword(resetPasswordInput)
      toast.success(`Password reset for ${updated.name}.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to reset password.')
    } finally {
      setResetSubmitting(false)
    }
  }

  const handleCopyPassword = async () => {
    if (!revealedPassword) return
    try {
      await navigator.clipboard.writeText(revealedPassword)
      toast.success('Temporary password copied to clipboard.')
    } catch {
      toast.error('Could not copy automatically. Please copy the password manually.')
    }
  }

  const handleToggleActive = async (driver, nextActive) => {
    setTogglingId(driver.id)
    try {
      const updated = await setDriverActive(driver.id, nextActive)
      setDrivers((prev) => prev.map((item) => (item.id === driver.id ? updated : item)))
      toast.success(
        nextActive
          ? `Driver ${updated.name} activated.`
          : `Driver ${updated.name} deactivated.`
      )
      setConfirmDriver(null)
    } catch (err) {
      toast.error(err?.message || 'Could not update driver status.')
    } finally {
      setTogglingId(null)
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Driver name',
      sortable: true,
      render: (driver) => (
        <span className="font-label text-light-on-surface">{driver.name}</span>
      ),
    },
    {
      key: 'email',
      label: 'Google account email',
      sortable: true,
      render: (driver) => (
        <span className="text-light-on-surface-muted">{driver.email || '—'}</span>
      ),
    },
    {
      key: 'loginId',
      label: 'Login ID',
      sortable: true,
      tabular: true,
      render: (driver) => driver.loginId || '—',
    },
    {
      key: 'active',
      label: 'Status',
      sortable: true,
      render: (driver) => (
        <Badge variant={driver.active ? 'success' : 'warning'} dot>
          {driver.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'action',
      label: 'Actions',
      align: 'right',
      render: (driver) => (
        <div className="flex items-center justify-end gap-2.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => openResetModal(driver)}
            className="font-label text-label-md text-live hover:underline"
          >
            Reset password
          </button>
          {driver.active ? (
            <button
              type="button"
              disabled={togglingId === driver.id}
              onClick={() => setConfirmDriver(driver)}
              className="font-label text-label-md text-error hover:underline disabled:opacity-50"
            >
              Deactivate
            </button>
          ) : (
            <button
              type="button"
              disabled={togglingId === driver.id}
              onClick={() => handleToggleActive(driver, true)}
              className="font-label text-label-md text-live hover:underline disabled:opacity-50"
            >
              {togglingId === driver.id ? 'Activating...' : 'Activate'}
            </button>
          )}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Drivers</h1>
          <p className="font-body text-body-md text-light-on-surface-muted tabular-nums">
            {totalElements} {totalElements === 1 ? 'driver' : 'drivers'} registered. Drivers sign in
            with Google in the mobile app.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon="download"
            onClick={async () => {
              try {
                await exportDriversCsv({ collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined })
                toast.success('Exported drivers.csv')
              } catch (err) {
                toast.error(err?.message || 'Failed to export drivers CSV.')
              }
            }}
          >
            Export CSV
          </Button>
          <Button variant="secondary" onClick={() => setCsvOpen(true)}>
            Import CSV
          </Button>
          <Button variant="primary" icon="add" onClick={openAddModal}>
            Add driver
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="w-full sm:w-80">
            <Input
              aria-label="Search drivers"
              type="search"
              leftIcon="search"
              placeholder="Search name, email, or login ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          {isOwnerWithoutCollege && colleges.length > 0 ? (
            <select
              aria-label="Select college"
              value={selectedCollegeId}
              onChange={(e) => {
                setLoading(true)
                setPage(0)
                setSelectedCollegeId(e.target.value)
              }}
              className="px-4 py-2.5 rounded-lg bg-light-surface-card border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-live"
            >
              {colleges.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredDrivers}
        loading={loading}
        error={error}
        onRetry={retryLoadDrivers}
        initialSort={{ key: 'name', direction: 'asc' }}
        emptyTitle={searchQuery ? 'No matching drivers' : 'No drivers yet'}
        emptyDescription={
          searchQuery
            ? 'Try clearing your search query.'
            : 'Add your first driver so they can sign in to My Bus Tracker.'
        }
        emptyAction={
          !searchQuery ? (
            <Button variant="primary" icon="add" onClick={openAddModal}>
              Add driver
            </Button>
          ) : null
        }
      />

      {totalPages > 1 ? (
        <div className="flex items-center justify-between gap-4">
          <p className="font-body text-body-sm text-light-on-surface-muted tabular-nums">
            Page {page + 1} of {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              disabled={page <= 0 || loading}
              onClick={() => {
                setLoading(true)
                setPage((p) => Math.max(0, p - 1))
              }}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={page + 1 >= totalPages || loading}
              onClick={() => {
                setLoading(true)
                setPage((p) => p + 1)
              }}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add new driver">
        <form onSubmit={handleAddDriver} noValidate className="flex flex-col gap-4">
          {isOwnerWithoutCollege && colleges.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="driver-college" className="font-label text-label-md text-light-on-surface">
                College
              </label>
              <select
                id="driver-college"
                value={form.collegeId || selectedCollegeId}
                onChange={(e) => setForm((prev) => ({ ...prev, collegeId: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-live"
              >
                {colleges.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
              {formErrors.collegeId ? (
                <p role="alert" className="font-label text-label-sm text-error">
                  {formErrors.collegeId}
                </p>
              ) : null}
            </div>
          ) : null}

          <Input
            label="Full name"
            name="name"
            placeholder="Rajesh Kumar"
            maxLength={200}
            value={form.name}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, name: e.target.value }))
              if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: undefined }))
            }}
            error={formErrors.name}
          />

          <Input
            label="Google account email"
            name="email"
            type="email"
            placeholder="driver.name@gmail.com"
            maxLength={255}
            value={form.email}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, email: e.target.value }))
              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }))
            }}
            error={formErrors.email}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Login ID (optional)"
              name="loginId"
              placeholder="DRV-01"
              maxLength={50}
              tabular
              value={form.loginId}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, loginId: e.target.value }))
                if (formErrors.loginId) setFormErrors((prev) => ({ ...prev, loginId: undefined }))
              }}
              error={formErrors.loginId}
            />

            <Input
              label="Date of birth (optional)"
              name="dob"
              type="date"
              value={form.dob}
              onChange={(e) => setForm((prev) => ({ ...prev, dob: e.target.value }))}
            />
          </div>

          <Input
            label="Initial password (optional)"
            name="password"
            type="password"
            placeholder="At least 8 characters"
            value={form.password}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, password: e.target.value }))
              if (formErrors.password) setFormErrors((prev) => ({ ...prev, password: undefined }))
            }}
            error={formErrors.password}
          />

          <footer className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting ? 'Adding...' : 'Add driver'}
            </Button>
          </footer>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        onClose={closeResetModal}
        title={revealedPassword ? 'Temporary password created' : `Reset password for ${resetTarget?.name || 'driver'}`}
      >
        {revealedPassword ? (
          <div className="flex flex-col gap-4">
            <p className="font-body text-body-md text-light-on-surface-muted">
              Copy and share this password now. It will not be shown again after you close this dialog.
            </p>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-light-surface border border-light-outline-variant">
              <code className="flex-1 font-mono text-body-md text-light-on-surface select-all break-all">
                {revealedPassword}
              </code>
              <Button variant="secondary" icon="content_copy" onClick={handleCopyPassword}>
                Copy
              </Button>
            </div>
            <footer className="flex justify-end pt-2">
              <Button variant="primary" onClick={closeResetModal}>
                Done
              </Button>
            </footer>
          </div>
        ) : (
          <form onSubmit={handleResetPassword} noValidate className="flex flex-col gap-4">
            <p className="font-body text-body-md text-light-on-surface-muted">
              Set a new temporary password (minimum 8 characters) for{' '}
              <span className="font-label text-light-on-surface">{resetTarget?.name}</span>.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="New temporary password"
                  name="newPassword"
                  type="text"
                  value={resetPasswordInput}
                  onChange={(e) => {
                    setResetPasswordInput(e.target.value)
                    if (resetPasswordError) setResetPasswordError('')
                  }}
                  error={resetPasswordError}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  try {
                    setResetPasswordInput(generateTempPassword())
                  } catch (err) {
                    toast.error(err.message)
                  }
                  setResetPasswordError('')
                }}
              >
                Generate
              </Button>
            </div>
            <footer className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={closeResetModal} disabled={resetSubmitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={resetSubmitting}>
                {resetSubmitting ? 'Resetting...' : 'Reset password'}
              </Button>
            </footer>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDriver)}
        title={`Deactivate ${confirmDriver?.name || 'driver'}?`}
        message="This driver will no longer be able to sign in to My Bus Tracker until reactivated."
        confirmLabel="Deactivate driver"
        variant="danger"
        loading={Boolean(confirmDriver && togglingId === confirmDriver.id)}
        onCancel={() => setConfirmDriver(null)}
        onConfirm={() => confirmDriver && handleToggleActive(confirmDriver, false)}
      />
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import drivers CSV"
        requiredHeaders="email, name (optional: login_id, password, dob)"
        templateFilename="drivers-sample.csv"
        templateContent={['email,name,login_id,password,dob', 'driver1@college.edu,Ramesh,DRV101,Pass1234,1990-05-12', 'driver2@college.edu,Suresh,,,1988-11-03'].join('\n')}
        previewColumns={[
          { key: 'email', label: 'Email' },
          { key: 'name', label: 'Name' },
          { key: 'loginId', label: 'Login ID' },
          { key: 'dob', label: 'DOB' },
        ]}
        onUpload={importDriversCsv}
        collegeId={isOwnerWithoutCollege ? selectedCollegeId : undefined}
        onImported={(res) => {
          toast.success(`Imported ${res.validCount} driver(s).`)
          setReloadTick((n) => n + 1)
        }}
      />
    </div>
  )
}
