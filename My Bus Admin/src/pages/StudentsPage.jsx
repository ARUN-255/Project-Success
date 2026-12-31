import { useCallback, useEffect, useState } from 'react'
import DataTable from '../components/DataTable'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Input from '../components/ui/Input'
import Modal from '../components/ui/Modal'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import {
  createStudent,
  getStudentRoutePref,
  listColleges,
  listStudents,
  resetStudentRegistration,
  setStudentActive,
  setStudentShareLocation,
  uploadStudentsCsv,
  exportStudentsCsv,
} from '../services/api'

const PAGE_SIZE = 20

const SAMPLE_CSV_CONTENT = [
  'reg_no,name,college_email,department,year,dob,address',
  'CS2024001,Asha Nair,asha.nair@college.edu,CSE,2,2005-04-18,12 Anna Nagar Chennai',
  'EC2024014,Karthik Raj,karthik.raj@college.edu,ECE,1,2006-09-02,45 Velachery Main Rd',
].join('\n')

const INITIAL_FORM = {
  regNo: '',
  name: '',
  collegeEmail: '',
  department: '',
  year: '1',
  dob: '',
  address: '',
  collegeId: '',
}

function parseCsvPreviewRows(text, maxRows = 5) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length === 0) return { headers: [], rows: [] }
  const headers = lines[0].split(',').map((h) => h.trim())
  const rows = lines.slice(1, 1 + maxRows).map((line) => line.split(',').map((c) => c.trim()))
  return { headers, rows }
}

export default function StudentsPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(
    session?.collegeId ? String(session.collegeId) : ''
  )

  const [students, setStudents] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(!isOwnerWithoutCollege)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)

  const [departmentFilter, setDepartmentFilter] = useState('')
  const [regSearch, setRegSearch] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedQuery(regSearch.trim())
      setPage(0)
    }, 300)
    return () => clearTimeout(id)
  }, [regSearch])

  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(INITIAL_FORM)
  const [formErrors, setFormErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  const [csvOpen, setCsvOpen] = useState(false)
  const [csvFile, setCsvFile] = useState(null)
  const [csvPreview, setCsvPreview] = useState({ headers: [], rows: [] })
  const [csvDryRun, setCsvDryRun] = useState(false)
  const [csvSubmitting, setCsvSubmitting] = useState(false)
  const [csvResult, setCsvResult] = useState(null)
  const [csvError, setCsvError] = useState('')

  const [confirmDeactivate, setConfirmDeactivate] = useState(null)
  const [confirmReset, setConfirmReset] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const [prefTarget, setPrefTarget] = useState(null)
  const [prefLoading, setPrefLoading] = useState(false)
  const [prefItems, setPrefItems] = useState([])
  const [prefError, setPrefError] = useState('')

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
        // Handled when loading students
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
    listStudents({
      collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
      department: departmentFilter.trim() || undefined,
      q: debouncedQuery || undefined,
      page,
      size: PAGE_SIZE,
    })
      .then((data) => {
        if (cancelled) return
        const content = Array.isArray(data?.content) ? data.content : Array.isArray(data) ? data : []
        setStudents(content)
        setTotalPages(typeof data?.totalPages === 'number' ? data.totalPages : content.length > 0 ? 1 : 0)
        setTotalElements(typeof data?.totalElements === 'number' ? data.totalElements : content.length)
        setError(null)
      })
      .catch((err) => {
        if (cancelled) return
        setError(err?.message || 'Failed to load students.')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [isOwnerWithoutCollege, selectedCollegeId, departmentFilter, debouncedQuery, page, reloadTick])

  const retryLoadStudents = useCallback(() => {
    setLoading(true)
    setError(null)
    setReloadTick((n) => n + 1)
  }, [])

  const filteredStudents = students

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
    if (!form.regNo.trim()) {
      errors.regNo = 'Registration number is required.'
    } else if (form.regNo.trim().length > 50) {
      errors.regNo = 'Must be 50 characters or fewer.'
    }
    if (!form.name.trim()) {
      errors.name = 'Name is required.'
    } else if (form.name.trim().length > 200) {
      errors.name = 'Must be 200 characters or fewer.'
    }
    if (!form.department.trim()) {
      errors.department = 'Department is required.'
    } else if (form.department.trim().length > 100) {
      errors.department = 'Must be 100 characters or fewer.'
    }
    const yearNum = Number(form.year)
    if (!Number.isInteger(yearNum) || yearNum < 1 || yearNum > 4) {
      errors.year = 'Year must be between 1 and 4.'
    }
    const email = (form.collegeEmail || '').trim()
    if (!email) {
      errors.collegeEmail = 'College email is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.collegeEmail = 'Enter a valid college email address.'
    }
    if (!form.dob) {
      errors.dob = 'Date of birth is required.'
    }
    if (isOwnerWithoutCollege && !form.collegeId && !selectedCollegeId) {
      errors.collegeId = 'College is required.'
    }
    return errors
  }

  const handleAddStudent = async (event) => {
    event.preventDefault()
    const errors = validateForm()
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return

    setSubmitting(true)
    try {
      const created = await createStudent({
        collegeId: isOwnerWithoutCollege ? form.collegeId || selectedCollegeId : undefined,
        regNo: form.regNo,
        name: form.name,
        collegeEmail: form.collegeEmail,
        department: form.department,
        year: form.year,
        dob: form.dob,
        address: form.address,
      })
      setStudents((prev) => [created, ...prev])
      setTotalElements((n) => n + 1)
      setAddOpen(false)
      toast.success(`Student ${created.regNo} added.`)
    } catch (err) {
      toast.error(err?.message || 'Failed to add student.')
    } finally {
      setSubmitting(false)
    }
  }

  const openCsvModal = () => {
    setCsvFile(null)
    setCsvPreview({ headers: [], rows: [] })
    setCsvDryRun(false)
    setCsvResult(null)
    setCsvError('')
    setCsvOpen(true)
  }

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'students-sample.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleCsvFileChange = async (event) => {
    const file = event.target.files?.[0] || null
    setCsvFile(file)
    setCsvResult(null)
    setCsvError('')
    if (!file) {
      setCsvPreview({ headers: [], rows: [] })
      return
    }
    try {
      const text = typeof file.text === 'function' ? await file.text() : ''
      if (text) {
        setCsvPreview(parseCsvPreviewRows(text, 5))
      } else {
        setCsvPreview({ headers: [], rows: [] })
      }
    } catch {
      setCsvPreview({ headers: [], rows: [] })
    }
  }

  const handleCsvSubmit = async (event) => {
    event.preventDefault()
    if (!csvFile) {
      setCsvError('Please choose a CSV file first.')
      return
    }
    setCsvSubmitting(true)
    setCsvError('')
    try {
      const result = await uploadStudentsCsv(csvFile, {
        collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined,
        dryRun: csvDryRun,
      })
      setCsvResult(result)
      if (!csvDryRun && result?.validCount > 0) {
        retryLoadStudents()
        toast.success(`Imported ${result.validCount} student${result.validCount === 1 ? '' : 's'}.`)
        if (!(result?.errorCount > 0) && !(Array.isArray(result?.errors) && result.errors.length > 0)) {
          setCsvOpen(false)
        }
      } else if (csvDryRun) {
        toast.success(`Dry run complete: ${result?.validCount ?? 0} valid, ${result?.errorCount ?? 0} errors.`)
      }
    } catch (err) {
      setCsvError(err?.message || 'CSV upload failed.')
      toast.error(err?.message || 'CSV upload failed.')
    } finally {
      setCsvSubmitting(false)
    }
  }

  const handleToggleActive = async (student, nextActive) => {
    setBusyId(student.id)
    try {
      const updated = await setStudentActive(student.id, nextActive)
      setStudents((prev) => prev.map((item) => (item.id === student.id ? updated : item)))
      toast.success(
        nextActive
          ? `Student ${updated.regNo} activated.`
          : `Student ${updated.regNo} deactivated.`
      )
      setConfirmDeactivate(null)
    } catch (err) {
      toast.error(err?.message || 'Could not update student status.')
    } finally {
      setBusyId(null)
    }
  }

  const handleResetRegistration = async (student) => {
    setBusyId(student.id)
    try {
      const updated = await resetStudentRegistration(student.id)
      setStudents((prev) => prev.map((item) => (item.id === student.id ? updated : item)))
      toast.success(`Registration reset for ${updated.regNo}.`)
      setConfirmReset(null)
    } catch (err) {
      toast.error(err?.message || 'Could not reset student registration.')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleShareLocation = async (student) => {
    setBusyId(student.id)
    const nextAllowed = !student.shareLocationAllowed
    try {
      const updated = await setStudentShareLocation(student.id, nextAllowed)
      setStudents((prev) => prev.map((item) => (item.id === student.id ? updated : item)))
      toast.success(
        nextAllowed
          ? `${updated.regNo} may now share location.`
          : `Location sharing disabled for ${updated.regNo}.`
      )
    } catch (err) {
      toast.error(err?.message || 'Could not update location sharing permission.')
    } finally {
      setBusyId(null)
    }
  }

  const handleViewRoutePref = async (student) => {
    setPrefTarget(student)
    setPrefLoading(true)
    setPrefItems([])
    setPrefError('')
    try {
      const data = await getStudentRoutePref(student.id)
      setPrefItems(Array.isArray(data) ? data : [])
    } catch (err) {
      setPrefError(err?.message || 'Could not load saved route preferences.')
    } finally {
      setPrefLoading(false)
    }
  }

  const columns = [
    {
      key: 'regNo',
      label: 'Reg No',
      sortable: true,
      tabular: true,
      render: (student) => (
        <span className="font-label text-light-on-surface">{student.regNo}</span>
      ),
    },
    {
      key: 'name',
      label: 'Name',
      sortable: true,
    },
    {
      key: 'department',
      label: 'Dept / Year',
      sortable: true,
      render: (student) => (
        <span className="tabular-nums">
          {student.department} · Y{student.year}
        </span>
      ),
    },
    {
      key: 'shareLocationAllowed',
      label: 'May share location',
      render: (student) => (
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(student.shareLocationAllowed)}
          aria-label={`May share location for ${student.regNo}`}
          disabled={busyId === student.id}
          onClick={() => handleToggleShareLocation(student)}
          className={[
            'px-2.5 py-1 rounded-full font-label text-label-sm border transition-colors disabled:opacity-50',
            student.shareLocationAllowed
              ? 'bg-live-container text-live border-live/30'
              : 'bg-light-surface text-light-on-surface-muted border-light-outline-variant',
          ].join(' ')}
        >
          {student.shareLocationAllowed ? 'Allowed' : 'Off'}
        </button>
      ),
    },
    {
      key: 'active',
      label: 'Status',
      sortable: true,
      render: (student) => (
        <Badge variant={student.active ? 'success' : 'warning'} dot>
          {student.active ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'action',
      label: 'Actions',
      align: 'right',
      render: (student) => (
        <div className="flex items-center justify-end gap-2.5 whitespace-nowrap">
          <button
            type="button"
            onClick={() => handleViewRoutePref(student)}
            className="font-label text-label-md text-light-on-surface-muted hover:text-light-on-surface hover:underline"
          >
            Route pref
          </button>
          <button
            type="button"
            disabled={busyId === student.id}
            onClick={() => setConfirmReset(student)}
            className="font-label text-label-md text-live hover:underline disabled:opacity-50"
          >
            Reset reg
          </button>
          {student.active ? (
            <button
              type="button"
              disabled={busyId === student.id}
              onClick={() => setConfirmDeactivate(student)}
              className="font-label text-label-md text-error hover:underline disabled:opacity-50"
            >
              Deactivate
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === student.id}
              onClick={() => handleToggleActive(student, true)}
              className="font-label text-label-md text-live hover:underline disabled:opacity-50"
            >
              Activate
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
          <h1 className="font-headline text-headline-lg text-light-on-surface">Students</h1>
          <p className="font-body text-body-md text-light-on-surface-muted tabular-nums">
            {totalElements} {totalElements === 1 ? 'student' : 'students'} in directory.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon="download"
            onClick={async () => {
              try {
                await exportStudentsCsv({ collegeId: isOwnerWithoutCollege ? selectedCollegeId : undefined, department: departmentFilter || undefined, q: debouncedQuery || undefined })
                toast.success('Exported students.csv')
              } catch (err) {
                toast.error(err?.message || 'Failed to export students CSV.')
              }
            }}
          >
            Export CSV
          </Button>
          <Button variant="secondary" icon="upload_file" onClick={openCsvModal}>
            Upload CSV
          </Button>
          <Button variant="primary" icon="add" onClick={openAddModal}>
            Add student
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-full sm:w-64">
          <Input
            aria-label="Search by registration number"
            type="search"
            leftIcon="search"
            placeholder="Filter reg no on this page..."
            value={regSearch}
            onChange={(e) => setRegSearch(e.target.value)}
          />
        </div>

        <div className="w-full sm:w-52">
          <Input
            aria-label="Filter by department"
            type="text"
            placeholder="Department (e.g. CSE)"
            value={departmentFilter}
            onChange={(e) => {
              setLoading(true)
              setPage(0)
              setDepartmentFilter(e.target.value)
            }}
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

      <DataTable
        columns={columns}
        data={filteredStudents}
        loading={loading}
        error={error}
        onRetry={retryLoadStudents}
        initialSort={{ key: 'regNo', direction: 'asc' }}
        emptyTitle={regSearch || departmentFilter ? 'No matching students' : 'No students yet'}
        emptyDescription={
          regSearch || departmentFilter
            ? 'Try clearing the registration number or department filter.'
            : 'Add students individually or import a roster CSV.'
        }
        emptyAction={
          !regSearch && !departmentFilter ? (
            <Button variant="primary" icon="add" onClick={openAddModal}>
              Add student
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

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add student">
        <form onSubmit={handleAddStudent} noValidate className="flex flex-col gap-4">
          {isOwnerWithoutCollege && colleges.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="student-college" className="font-label text-label-md text-light-on-surface">
                College
              </label>
              <select
                id="student-college"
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
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Registration number"
              name="regNo"
              placeholder="CS2024001"
              maxLength={50}
              tabular
              value={form.regNo}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, regNo: e.target.value }))
                if (formErrors.regNo) setFormErrors((prev) => ({ ...prev, regNo: undefined }))
              }}
              error={formErrors.regNo}
            />
            <Input
              label="Department"
              name="department"
              placeholder="CSE"
              maxLength={100}
              value={form.department}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, department: e.target.value }))
                if (formErrors.department) setFormErrors((prev) => ({ ...prev, department: undefined }))
              }}
              error={formErrors.department}
            />
          </div>

          <Input
            label="Full name"
            name="name"
            placeholder="Asha Nair"
            maxLength={200}
            value={form.name}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, name: e.target.value }))
              if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: undefined }))
            }}
            error={formErrors.name}
          />

          <Input
            label="College email"
            name="collegeEmail"
            type="email"
            placeholder="asha.nair@college.edu"
            maxLength={200}
            value={form.collegeEmail}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, collegeEmail: e.target.value }))
              if (formErrors.collegeEmail) setFormErrors((prev) => ({ ...prev, collegeEmail: undefined }))
            }}
            error={formErrors.collegeEmail}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Year (1–4)"
              name="year"
              type="number"
              min={1}
              max={4}
              value={form.year}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, year: e.target.value }))
                if (formErrors.year) setFormErrors((prev) => ({ ...prev, year: undefined }))
              }}
              error={formErrors.year}
            />
            <Input
              label="Date of birth"
              name="dob"
              type="date"
              value={form.dob}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, dob: e.target.value }))
                if (formErrors.dob) setFormErrors((prev) => ({ ...prev, dob: undefined }))
              }}
              error={formErrors.dob}
            />
          </div>

          <Input
            label="Address (optional)"
            name="address"
            placeholder="12 Anna Nagar, Chennai"
            maxLength={500}
            value={form.address}
            onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
          />

          <footer className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {submitting ? 'Adding...' : 'Add student'}
            </Button>
          </footer>
        </form>
      </Modal>

      <Modal open={csvOpen} onClose={() => setCsvOpen(false)} title="Upload students CSV">
        <form onSubmit={handleCsvSubmit} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-light-surface border border-light-outline-variant">
            <div className="text-body-sm text-light-on-surface-muted">
              Required headers: <code>reg_no, name, college_email, department, year, dob</code> (optional: <code>address</code>)
            </div>
            <Button type="button" variant="secondary" icon="download" onClick={handleDownloadSampleCsv}>
              Download sample
            </Button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="students-csv-file" className="font-label text-label-md text-light-on-surface">
              CSV file
            </label>
            <input
              id="students-csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="text-body-sm text-light-on-surface"
            />
          </div>

          {csvPreview.headers.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-light-outline-variant">
              <table className="w-full text-left text-body-sm">
                <thead className="bg-light-surface">
                  <tr>
                    {csvPreview.headers.map((h, i) => (
                      <th key={`${h}-${i}`} className="px-3 py-2 font-label text-light-on-surface">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvPreview.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-t border-light-outline-variant">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-1.5 text-light-on-surface-muted">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-body-sm text-light-on-surface">
            <input
              type="checkbox"
              checked={csvDryRun}
              onChange={(e) => setCsvDryRun(e.target.checked)}
            />
            Dry run (validate only, do not save)
          </label>

          {csvError ? (
            <p role="alert" className="font-label text-label-sm text-error">
              {csvError}
            </p>
          ) : null}

          {csvResult ? (
            <div className="flex flex-col gap-2 p-3 rounded-lg bg-light-surface border border-light-outline-variant">
              <p className="font-label text-label-md text-light-on-surface tabular-nums">
                Valid rows: {csvResult.validCount ?? 0} · Errors: {csvResult.errorCount ?? 0}
              </p>
              {Array.isArray(csvResult.errors) && csvResult.errors.length > 0 ? (
                <ul className="list-disc pl-5 text-body-sm text-error max-h-40 overflow-y-auto">
                  {csvResult.errors.map((errMsg, idx) => (
                    <li key={idx}>{errMsg}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <footer className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setCsvOpen(false)} disabled={csvSubmitting}>
              Close
            </Button>
            <Button type="submit" variant="primary" loading={csvSubmitting}>
              {csvSubmitting ? 'Uploading...' : csvDryRun ? 'Validate CSV' : 'Upload CSV'}
            </Button>
          </footer>
        </form>
      </Modal>

      <Modal
        open={Boolean(prefTarget)}
        onClose={() => setPrefTarget(null)}
        title={`Saved route preferences — ${prefTarget?.regNo || ''}`}
      >
        <div className="flex flex-col gap-3">
          {prefLoading ? (
            <p className="text-body-md text-light-on-surface-muted">Loading preferences...</p>
          ) : prefError ? (
            <p role="alert" className="text-body-sm text-error">{prefError}</p>
          ) : prefItems.length === 0 ? (
            <p className="text-body-md text-light-on-surface-muted">No route preference saved.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {prefItems.map((item, idx) => (
                <div
                  key={`${item.tripType}-${idx}`}
                  className="flex items-center justify-between p-3 rounded-lg bg-light-surface border border-light-outline-variant"
                >
                  <span className="font-label text-label-md text-light-on-surface">{item.tripType}</span>
                  <span className="text-body-sm text-light-on-surface-muted tabular-nums">
                    Route #{item.routeId} · Stop #{item.stopId}
                  </span>
                </div>
              ))}
            </div>
          )}
          <footer className="flex justify-end pt-2">
            <Button variant="secondary" onClick={() => setPrefTarget(null)}>
              Close
            </Button>
          </footer>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeactivate)}
        title={`Deactivate ${confirmDeactivate?.regNo || 'student'}?`}
        message="This student will be marked inactive and will lose access until reactivated."
        confirmLabel="Deactivate student"
        variant="danger"
        loading={Boolean(confirmDeactivate && busyId === confirmDeactivate.id)}
        onCancel={() => setConfirmDeactivate(null)}
        onConfirm={() => confirmDeactivate && handleToggleActive(confirmDeactivate, false)}
      />

      <ConfirmDialog
        open={Boolean(confirmReset)}
        title={`Reset registration for ${confirmReset?.regNo || 'student'}?`}
        message="This clears the student's bound college email and any DOB verification lockout so they can register again."
        confirmLabel="Reset registration"
        variant="danger"
        loading={Boolean(confirmReset && busyId === confirmReset.id)}
        onCancel={() => setConfirmReset(null)}
        onConfirm={() => confirmReset && handleResetRegistration(confirmReset)}
      />
    </div>
  )
}
