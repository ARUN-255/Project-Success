import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContextValue'
import * as api from '../services/api'
import ReportBugPage from './ReportBugPage'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    listBugReports: vi.fn(),
  }
})

describe('ReportBugPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows Bronzera Labs message for ADMIN without calling GET /bug-reports', () => {
    render(
      <AuthContext.Provider value={{ session: { role: 'ADMIN', collegeId: 3, email: 'admin@demo.edu' } }}>
        <ReportBugPage />
      </AuthContext.Provider>
    )

    expect(screen.getByText('Bug reports are handled by Bronzera Labs.')).toBeInTheDocument()
    expect(api.listBugReports).not.toHaveBeenCalled()
  })

  it('renders bug reports list with thumbnail for OWNER', async () => {
    api.listBugReports.mockResolvedValue({
      content: [
        {
          id: 5,
          appName: 'My Bus Tracker',
          appVersion: '1.2.0',
          deviceInfo: 'Pixel 7',
          description: 'Map flickers on resume',
          screenshotUrl: 'https://example.com/shot.png',
          createdAt: '2026-12-18T03:00:00Z',
        },
      ],
    })

    render(
      <AuthContext.Provider value={{ session: { role: 'OWNER', collegeId: null, email: 'owner@bronzera.com' } }}>
        <ReportBugPage />
      </AuthContext.Provider>
    )

    expect(await screen.findByText('Map flickers on resume')).toBeInTheDocument()
    expect(screen.getByText('My Bus Tracker')).toBeInTheDocument()
    expect(screen.getByAltText('Screenshot for bug report 5')).toBeInTheDocument()
  })
})
