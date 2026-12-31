import { useState } from 'react'
import Button from './ui/Button'
import Modal from './ui/Modal'

export default function CsvImportModal({
  open,
  onClose,
  title,
  templateFilename,
  templateContent,
  requiredHeaders,
  previewColumns,
  onUpload,
  onImported,
  collegeId,
}) {
  const [file, setFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')

  const handleClose = () => {
    setFile(null)
    setPreview(null)
    setError('')
    onClose()
  }

  const handleDownloadTemplate = () => {
    const blob = new Blob([templateContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = templateFilename
    link.click()
    URL.revokeObjectURL(url)
  }

  const handlePreview = async () => {
    if (!file) {
      setError('Select a CSV file first.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const result = await onUpload(file, { collegeId, dryRun: true })
      setPreview(result)
    } catch (err) {
      setError(err?.message || 'Failed to validate CSV.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirm = async () => {
    if (!file) return
    setSubmitting(true)
    setError('')
    try {
      const result = await onUpload(file, { collegeId, dryRun: false })
      if (result?.errorCount > 0) {
        setPreview(result)
        setError('Fix the row errors before importing.')
        return
      }
      onImported(result)
      handleClose()
    } catch (err) {
      setError(err?.message || 'Failed to import CSV.')
    } finally {
      setSubmitting(false)
    }
  }

  const canConfirm = preview && preview.validCount > 0 && preview.errorCount === 0

  return (
    <Modal open={open} onClose={handleClose} title={title}>
      <div className="space-y-4">
                  {requiredHeaders ? (
            <p className="text-body-sm text-light-on-surface-muted">
              Required headers: <code>{requiredHeaders}</code>
            </p>
          ) : null}
<div className="flex flex-wrap items-center justify-between gap-2">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null)
              setPreview(null)
              setError('')
            }}
            className="text-sm text-light-on-surface-muted file:mr-3 file:rounded file:border-0 file:bg-light-surface-container file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-light-on-surface hover:file:bg-light-surface-card"
          />
          <Button variant="secondary" size="sm" onClick={handleDownloadTemplate}>
            Download template
          </Button>
        </div>

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-400">
            {error}
          </p>
        ) : null}

        {preview ? (
          <div className="space-y-3">
            <div className="flex gap-4 text-sm font-medium">
              <span className="text-emerald-400">Valid rows: {preview.validCount}</span>
              <span className={preview.errorCount > 0 ? 'text-red-400' : 'text-light-on-surface-muted'}>
                Errors: {preview.errorCount}
              </span>
            </div>

            {Array.isArray(preview.errors) && preview.errors.length > 0 ? (
              <ul className="max-h-40 space-y-1 overflow-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-400">
                {preview.errors.map((msg, idx) => (
                  <li key={`${idx}-${msg}`}>{msg}</li>
                ))}
              </ul>
            ) : null}

            {Array.isArray(preview.validRows) && preview.validRows.length > 0 ? (
              <div className="max-h-48 overflow-auto rounded-lg border border-light-outline-variant">
                <table className="min-w-full divide-y divide-light-outline-variant text-xs">
                  <thead className="bg-light-surface">
                    <tr>
                      {previewColumns.map((col) => (
                        <th key={col.key} className="px-3 py-2 text-left font-semibold text-light-on-surface">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/60 bg-light-surface-card">
                    {preview.validRows.slice(0, 20).map((row, idx) => (
                      <tr key={idx}>
                        {previewColumns.map((col) => (
                          <td key={col.key} className="px-3 py-1.5 text-light-on-surface">
                            {row[col.key] ?? '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={handleClose} disabled={submitting}>
            Cancel
          </Button>
          {!canConfirm ? (
            <Button onClick={handlePreview} disabled={submitting || !file}>
              {submitting ? 'Validating...' : 'Preview CSV'}
            </Button>
          ) : (
            <Button onClick={handleConfirm} disabled={submitting}>
              {submitting ? 'Importing...' : `Confirm import (${preview.validCount})`}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
