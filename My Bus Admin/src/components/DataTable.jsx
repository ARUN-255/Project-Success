import { useMemo, useState } from 'react'
import Button from './ui/Button'

export default function DataTable({
  columns,
  data = [],
  rowKey = 'id',
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items to display yet.',
  emptyAction = null,
  initialSort = null,
}) {
  const [sort, setSort] = useState(initialSort)

  const sortedData = useMemo(() => {
    if (!sort?.key) return data
    const column = columns.find((col) => col.key === sort.key)
    if (!column) return data

    const multiplier = sort.direction === 'desc' ? -1 : 1
    return [...data].sort((a, b) => {
      const aVal = column.sortValue ? column.sortValue(a) : a[column.key]
      const bVal = column.sortValue ? column.sortValue(b) : b[column.key]

      if (aVal == null && bVal == null) return 0
      if (aVal == null) return 1
      if (bVal == null) return -1

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return (aVal - bVal) * multiplier
      }
      if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
        return (Number(aVal) - Number(bVal)) * multiplier
      }
      return String(aVal).localeCompare(String(bVal), undefined, { numeric: true, sensitivity: 'base' }) * multiplier
    })
  }, [columns, data, sort])

  const handleSort = (key) => {
    setSort((prev) => {
      if (prev?.key === key) {
        return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      }
      return { key, direction: 'asc' }
    })
  }

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading table"
        className="w-full overflow-x-auto rounded-xl bg-light-surface-card border border-light-outline-variant shadow-card"
      >
        <table className="w-full text-left border-collapse">
          <thead className="bg-light-surface-card border-b border-light-outline-variant">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={[
                    'px-4 py-3.5 text-light-on-surface-muted font-label text-label-md',
                    col.align === 'right' ? 'text-right' : '',
                  ].join(' ')}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {[1, 2, 3, 4].map((rowIdx) => (
              <tr key={rowIdx} className="h-[58px]">
                {columns.map((col) => (
                  <td key={col.key} className="px-4 py-3.5">
                    <div className="h-4 w-24 rounded-sm bg-light-surface-container animate-pulse" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="w-full rounded-xl bg-light-surface-card border border-error/40 shadow-card p-10 flex flex-col items-center justify-center text-center gap-3"
      >
        <div className="w-12 h-12 rounded-lg bg-error-container text-error flex items-center justify-center">
          <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
            error
          </span>
        </div>
        <h3 className="font-headline text-headline-md text-light-on-surface">Could not load data</h3>
        <p className="font-body text-body-md text-light-on-surface-muted max-w-md">{error}</p>
        {onRetry ? (
          <Button variant="secondary" icon="refresh" onClick={onRetry} className="mt-2">
            Try again
          </Button>
        ) : null}
      </div>
    )
  }

  if (!sortedData.length) {
    return (
      <div className="w-full rounded-xl bg-light-surface-card border border-light-outline-variant shadow-card p-12 flex flex-col items-center justify-center text-center gap-3">
        <div className="w-14 h-14 rounded-xl bg-light-primary-container border border-light-warm-border text-sunrise-orange flex items-center justify-center">
          <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
            directions_bus
          </span>
        </div>
        <h3 className="font-headline text-headline-md text-light-on-surface">{emptyTitle}</h3>
        <p className="font-body text-body-md text-light-on-surface-muted max-w-md">{emptyDescription}</p>
        {emptyAction ? <div className="mt-2">{emptyAction}</div> : null}
      </div>
    )
  }

  return (
    <div className="w-full overflow-x-auto rounded-xl bg-light-surface-card border border-light-outline-variant shadow-card">
      <table className="w-full text-left border-collapse">
        <thead className="sticky top-0 z-10 bg-light-surface-card border-b border-light-outline-variant">
          <tr>
            {columns.map((col) => {
              const isSorted = sort?.key === col.key
              const ariaSort = col.sortable
                ? isSorted
                  ? sort.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none'
                : undefined

              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={[
                    'px-4 py-3.5 text-light-on-surface-muted font-label text-label-md whitespace-nowrap',
                    col.align === 'right' ? 'text-right' : '',
                  ].join(' ')}
                >
                  {col.sortable ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center gap-1.5 hover:text-light-on-surface transition-colors duration-state-change"
                    >
                      <span>{col.label}</span>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {isSorted
                          ? sort.direction === 'asc'
                            ? 'arrow_upward'
                            : 'arrow_downward'
                          : 'unfold_more'}
                      </span>
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-light-outline-variant bg-light-surface-card">
          {sortedData.map((row) => (
            <tr
              key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
              className="min-h-[56px] hover:bg-light-surface-container transition-colors duration-state-change"
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={[
                    'px-4 py-3.5 font-body text-body-md text-light-on-surface whitespace-nowrap',
                    col.align === 'right' ? 'text-right' : '',
                    col.tabular ? 'tabular-nums' : '',
                  ].join(' ')}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
