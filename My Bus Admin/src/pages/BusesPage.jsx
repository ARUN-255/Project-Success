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
import { createBus, importBusesCsv, listBuses, listColleges, setBusActive } from '../services/api'

const INITIAL_FORM = {
  busNumber: '',
  registrationNumber: '',
  busType: 'NON_AC',
  photoUrl: '',
  collegeId: '',
}

export default function BusesPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(session?.collegeId ? String(session.collegeId) : '')

  const [buses, setBuses] = useState([])
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [addOpen, setAddOpen] = useState(false)
  const [csvOpen, setCsvOpen] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formErrors, setFormErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const [confirmBus, setConfirmBus] = useState(null)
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
        // Handled when loading buses if no collegeId is available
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
    listBuses({
      includeInactive: true,
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
    })
      .then((data) => {
        if (cancelled) return
        setBuses(Array.isArray(data) ? data : [])
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load buses.')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, reloadTick])

  const retryLoadBuses = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadTick((n) => n + 1)
  }, [])

  const filteredBuses = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return buses.filter((bus) => {
      if (statusFilter === 'active' && !bus.active) return false
      if (statusFilter === 'inactive' && bus.active) return false
      if (!query) return true
      return (
        bus.busNumber?.toLowerCase().includes(query) ||
        bus.registrationNumber?.toLowerCase().includes(query)
      )
    })
  }, [buses, searchQuery, statusFilter])

  const activeCount = useMemo(() => buses.filter((b) => b.active).length, [buses])
  const inactiveCount = buses.length - activeCount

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
    const busNum = form.busNumber.trim()
    const regNum = form.registrationNumber.trim()
    const photo = form.photoUrl.trim()

    if (!busNum) {
      errors.busNumber = 'Bus number is required.'
    } else if (busNum.length > 30) {
      errors.busNumber = 'Bus number must be 30 characters or fewer.'
    }

    if (!regNum) {
      errors.registrationNumber = 'Registration number is required.'
    } else if (regNum.length > 30) {
      errors.registrationNumber = 'Registration number must be 30 characters or fewer.'
    }

    if (form.busType !== 'AC' && form.busType !== 'NON_AC') {
      errors.busType = 'Bus type must be AC or NON_AC.'
    }

    if (photo) {
      if (photo.length > 500) {
        errors.photoUrl = 'Photo URL must be 500 characters or fewer.'
      } else if (!/^https?:\/\/.+/i.test(photo)) {
        errors.photoUrl = 'Photo URL must start with http:// or https://.'
      }
    }

    if (isOwnerWithoutCollege && !form.collegeId && !selectedCollegeId) {
      errors.collegeId = 'College is required.'
    }

    return errors
  }

  const handleAddBus = async (event) => {
    event.preventDefault()
    const errors = validateForm()
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const created = await createBus({
        collegeId: isOwnerWithoutCollege ? form.collegeId || selectedCollegeId : undefined,
        busNumber: form.busNumber,
        registrationNumber: form.registrationNumber,
        busType: form.busType,
        photoUrl: form.photoUrl,
      })
      setBuses((prev) => [...prev, created])
      setAddOpen(false)
      toast.success(`Bus ${created.busNumber} added to fleet.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to add bus.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleActive = async (bus, nextActive) => {
    setTogglingId(bus.id)
    try {
      const updated = await setBusActive(bus.id, nextActive)
      setBuses((prev) => prev.map((item) => (item.id === bus.id ? updated : item)))
      toast.success(
        nextActive
          ? `Bus ${updated.busNumber} activated.`
          : `Bus ${updated.busNumber} deactivated.`
      )
      setConfirmBus(null)
    } catch (err) {
      toast.error(err?.message || 'Could not update bus status.')
    } finally {
      setTogglingId(null)
    }
  }

  const columns = [
    {
      key: 'busNumber',
      label: 'Bus number',
      sortable: true,
      tabular: true,
      render: (bus) => <span className="font-label text-light-on-surface">{bus.busNumber}</span>,
    },
    {
      key: 'registrationNumber',
      label: 'Registration plate',
      sortable: true,
      tabular: true,
    },
    {
      key: 'busType',
      label: 'Bus type',
      sortable: true,
      render: (bus) => (
        <Badge variant={bus.busType === 'AC' ? 'live' : 'neutral'}>
          {bus.busType === 'AC' ? 'AC' : 'Non-AC'}
        </Badge>
      ),
    },
    {
      key: 'active',
      label: 'Status',
      sortable: true,
      render: (bus) => (
        <Badge variant={bus.active ? 'success' : 'warning'} dot>
          {bus.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      align: 'right',
      render: (bus) =>
        bus.active ? (
          <button
            type="button"
            disabled={togglingId === bus.id}
            onClick={() => setConfirmBus(bus)}
            className="font-label text-label-md text-error hover:underline disabled:opacity-50"
          >
            Deactivate
          </button>
        ) : (
          <button
            type="button"
            disabled={togglingId === bus.id}
            onClick={() => handleToggleActive(bus, true)}
            className="font-label text-label-md text-live hover:underline disabled:opacity-50"
          >
            {togglingId === bus.id ? 'Activating...' : 'Activate'}
          </button>
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Buses</h1>
          <p className="font-body text-body-md text-light-on-surface-muted tabular-nums">
            {buses.length} college {buses.length === 1 ? 'bus' : 'buses'} in fleet · {activeCount} active,{' '}
            {inactiveCount} inactive.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setCsvOpen(true)}>
            Import CSV
          </Button>
          <Button variant="primary" icon="add" onClick={openAddModal}>
            Add bus
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="w-full sm:w-80">
            <Input
              aria-label="Search buses"
              type="search"
              leftIcon="search"
              placeholder="Search bus number or plate..."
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

        <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-card border border-light-outline-variant">
          {[
            { id: 'all', label: 'All' },
            { id: 'active', label: 'Active' },
            { id: 'inactive', label: 'Inactive' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={[
                'px-3.5 py-1.5 rounded-sm font-label text-label-md transition-colors duration-state-change',
                statusFilter === tab.id
                  ? 'bg-live-container text-live'
                  : 'text-light-on-surface-muted hover:text-light-on-surface',
              ].join(' ')}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredBuses}
        loading={loading}
        error={error}
        onRetry={retryLoadBuses}
        initialSort={{ key: 'busNumber', direction: 'asc' }}
        emptyTitle={searchQuery || statusFilter !== 'all' ? 'No matching buses' : 'No buses in fleet yet'}
        emptyDescription={
          searchQuery || statusFilter !== 'all'
            ? 'Try clearing your search or switching the status filter.'
            : 'Add your first college bus to start managing routes and trips.'
        }
        emptyAction={
          !searchQuery && statusFilter === 'all' ? (
            <Button variant="primary" icon="add" onClick={openAddModal}>
              Add bus
            </Button>
          ) : null
        }
      />

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add new bus">
        <form onSubmit={handleAddBus} noValidate className="flex flex-col gap-4">
          {isOwnerWithoutCollege && colleges.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="bus-college" className="font-label text-label-md text-light-on-surface">
                College
              </label>
              <select
                id="bus-college"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Bus number"
              name="busNumber"
              placeholder="BUS-23"
              maxLength={30}
              tabular
              value={form.busNumber}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, busNumber: e.target.value }))
                if (formErrors.busNumber) setFormErrors((prev) => ({ ...prev, busNumber: undefined }))
              }}
              error={formErrors.busNumber}
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="bus-type" className="font-label text-label-md text-light-on-surface">
                Bus type
              </label>
              <select
                id="bus-type"
                name="busType"
                value={form.busType}
                onChange={(e) => setForm((prev) => ({ ...prev, busType: e.target.value }))}
                className="w-full px-4 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-body-md text-light-on-surface focus:outline-none focus:border-live focus:ring-2 focus:ring-live/20"
              >
                <option value="NON_AC">Non-AC (NON_AC)</option>
                <option value="AC">AC (AC)</option>
              </select>
              {formErrors.busType ? (
                <p role="alert" className="font-label text-label-sm text-error">
                  {formErrors.busType}
                </p>
              ) : null}
            </div>
          </div>

          <Input
            label="Registration number"
            name="registrationNumber"
            placeholder="TN-09-CB-4210"
            maxLength={30}
            tabular
            value={form.registrationNumber}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, registrationNumber: e.target.value }))
              if (formErrors.registrationNumber) {
                setFormErrors((prev) => ({ ...prev, registrationNumber: undefined }))
              }
            }}
            error={formErrors.registrationNumber}
          />

          <Input
            label="Photo URL (optional)"
            name="photoUrl"
            type="url"
            placeholder="https://..."
            maxLength={500}
            value={form.photoUrl}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, photoUrl: e.target.value }))
              if (formErrors.photoUrl) setFormErrors((prev) => ({ ...prev, photoUrl: undefined }))
            }}
            error={formErrors.photoUrl}
          />

          <footer className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting ? 'Adding...' : 'Add bus'}
            </Button>
          </footer>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmBus)}
        title={`Deactivate ${confirmBus?.busNumber || 'bus'}?`}
        message="This bus will be marked inactive and hidden from active fleet lists. You can reactivate it anytime."
        confirmLabel="Deactivate bus"
        variant="danger"
        loading={Boolean(confirmBus && togglingId === confirmBus.id)}
        onCancel={() => setConfirmBus(null)}
        onConfirm={() => confirmBus && handleToggleActive(confirmBus, false)}
      />
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Import buses CSV"
        templateFilename="buses-sample.csv"
        templateContent={['bus_number,registration_number,bus_type', 'B101,TN01AB1234,AC', 'B102,TN01CD5678,NON_AC'].join('\n')}
        previewColumns={[
          { key: 'busNumber', label: 'Bus No.' },
          { key: 'registrationNumber', label: 'Reg No.' },
          { key: 'busType', label: 'Type' },
        ]}
        onUpload={importBusesCsv}
        collegeId={isOwnerWithoutCollege ? selectedCollegeId : undefined}
        onImported={(res) => {
          toast.success(`Imported ${res.validCount} bus(es).`)
          retryLoadBuses()
        }}
      />
    </div>
  )
}
