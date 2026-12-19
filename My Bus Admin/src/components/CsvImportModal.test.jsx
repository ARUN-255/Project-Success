import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import CsvImportModal from './CsvImportModal'

describe('CsvImportModal', () => {
  it('shows row-level errors and blocks confirm on partial failure', async () => {
    const onUpload = vi.fn().mockResolvedValue({
      validCount: 1,
      errorCount: 1,
      errors: ['Row 2: bus_type must be AC or NON_AC'],
      validRows: [{ busNumber: 'B101', registrationNumber: 'TN01AB1234', busType: 'AC' }],
    })
    const onImported = vi.fn()

    const { container } = render(
      <CsvImportModal
        open
        onClose={() => {}}
        title="Import buses CSV"
        templateFilename="buses-sample.csv"
        templateContent="bus_number,registration_number,bus_type"
        previewColumns={[
          { key: 'busNumber', label: 'Bus No.' },
          { key: 'registrationNumber', label: 'Reg No.' },
          { key: 'busType', label: 'Type' },
        ]}
        onUpload={onUpload}
        onImported={onImported}
      />
    )

    const input = container.querySelector('input[type="file"]')
    const file = new File(['bus_number,registration_number,bus_type\nB101,TN01AB1234,AC\n'], 'buses.csv', {
      type: 'text/csv',
    })
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: /preview csv/i }))

    await waitFor(() => {
      expect(screen.getByText('Valid rows: 1')).toBeInTheDocument()
      expect(screen.getByText('Errors: 1')).toBeInTheDocument()
      expect(screen.getByText('Row 2: bus_type must be AC or NON_AC')).toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: /confirm import/i })).not.toBeInTheDocument()
    expect(onImported).not.toHaveBeenCalled()
  })

  it('calls confirm with dryRun=false when preview has zero errors', async () => {
    const onUpload = vi
      .fn()
      .mockResolvedValueOnce({
        validCount: 1,
        errorCount: 0,
        errors: [],
        validRows: [{ busNumber: 'B101', registrationNumber: 'TN01AB1234', busType: 'AC' }],
      })
      .mockResolvedValueOnce({
        validCount: 1,
        errorCount: 0,
        errors: [],
        validRows: [{ busNumber: 'B101', registrationNumber: 'TN01AB1234', busType: 'AC' }],
      })
    const onImported = vi.fn()
    const onClose = vi.fn()

    const { container } = render(
      <CsvImportModal
        open
        onClose={onClose}
        title="Import buses CSV"
        templateFilename="buses-sample.csv"
        templateContent="bus_number,registration_number,bus_type"
        previewColumns={[
          { key: 'busNumber', label: 'Bus No.' },
          { key: 'registrationNumber', label: 'Reg No.' },
          { key: 'busType', label: 'Type' },
        ]}
        onUpload={onUpload}
        onImported={onImported}
      />
    )

    const input = container.querySelector('input[type="file"]')
    const file = new File(['bus_number,registration_number,bus_type\nB101,TN01AB1234,AC\n'], 'buses.csv', {
      type: 'text/csv',
    })
    fireEvent.change(input, { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: /preview csv/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirm import \(1\)/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /confirm import \(1\)/i }))
    await waitFor(() => {
      expect(onUpload).toHaveBeenLastCalledWith(file, { collegeId: undefined, dryRun: false })
      expect(onImported).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })
})
