import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { AuthProvider } from '../context/AuthContext'
import { clearSession, setSession } from '../services/api'
import StudentsPage from './StudentsPage'

function makeJwt(expOffsetSeconds = 12 * 3600) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = btoa(
    JSON.stringify({
      sub: '7',
      role: 'ADMIN',
      collegeId: 3,
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  )
  return `${header}.${payload}.sig`
}

const INITIAL_STUDENTS_PAGE = {
  content: [
    {
      id: 10,
      collegeId: 3,
      regNo: 'CS2024001',
      name: 'Asha Nair',
      address: 'Chennai',
      department: 'CSE',
      year: 2,
      collegeEmail: 'asha@demo.edu',
      shareLocationAllowed: false,
      active: true,
    },
  ],
  totalElements: 1,
  totalPages: 1,
  number: 0,
  size: 20,
}

function renderStudents() {
  return render(
    <MemoryRouter initialEntries={['/students']}>
      <AuthProvider>
        <ToastProvider>
          <StudentsPage />
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  )
}

describe('StudentsPage', () => {
  beforeEach(() => {
    clearSession()
    setSession({
      token: makeJwt(),
      adminId: 7,
      role: 'ADMIN',
      collegeId: 3,
      email: 'admin@demo.edu',
      displayName: 'Admin',
    })
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads students from GET /api/v1/students', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => INITIAL_STUDENTS_PAGE,
    })
    vi.stubGlobal('fetch', fetchMock)

    renderStudents()

    expect(await screen.findByText('CS2024001')).toBeInTheDocument()
    expect(screen.getByText('Asha Nair')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/v1\/students\?page=0&size=20$/),
      expect.any(Object)
    )
  })

  it('uploads a CSV file and displays valid count and server error rows', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_STUDENTS_PAGE,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          validCount: 1,
          errorCount: 1,
          errors: ['Row 3: year must be between 1 and 4'],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_STUDENTS_PAGE,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderStudents()
    await screen.findByText('CS2024001')

    await user.click(screen.getByRole('button', { name: /upload csv/i }))
    const dialog = screen.getByRole('dialog', { name: /upload students csv/i })

    const csvContent =
      'reg_no,name,department,year,dob\nCS2024002,Ravi,CSE,2,2005-01-01\nCS2024003,Bad,CSE,9,2005-01-01'
    const file = new File([csvContent], 'students.csv', { type: 'text/csv' })
    const fileInput = within(dialog).getByLabelText(/csv file/i)
    await user.upload(fileInput, file)

    await user.click(within(dialog).getByRole('button', { name: /upload csv/i }))

    expect(await within(dialog).findByText(/valid rows: 1 · errors: 1/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/Row 3: year must be between 1 and 4/i)).toBeInTheDocument()
  })

  it('confirms before deactivating a student', async () => {
    const updated = { ...INITIAL_STUDENTS_PAGE.content[0], active: false }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => INITIAL_STUDENTS_PAGE,
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => updated,
      })
    vi.stubGlobal('fetch', fetchMock)

    const user = userEvent.setup()
    renderStudents()
    await screen.findByText('CS2024001')

    await user.click(screen.getByRole('button', { name: /^deactivate$/i }))
    const alertDialog = screen.getByRole('alertdialog', { name: /deactivate cs2024001\?/i })
    await user.click(within(alertDialog).getByRole('button', { name: /deactivate student/i }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringMatching(/\/api\/v1\/students\/10\/active\?active=false$/),
        expect.objectContaining({ method: 'PATCH' })
      )
    })
    expect(screen.getByRole('status')).toHaveTextContent(/student CS2024001 deactivated/i)
  })
})
