import { useCallback, useEffect, useState } from 'react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { useToast } from '../components/ui/toastContextValue'
import { useAuth } from '../context/authContextValue'
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncementRecipientCount,
  listAnnouncements,
  listColleges,
  listRoutes,
} from '../services/api'

const MAX_TITLE = 80
const MAX_BODY = 500
const DEFAULT_EXPIRY_DAYS = 7

function formatDateTime(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

export default function AnnouncementsPage() {
  const { session } = useAuth()
  const toast = useToast()
  const isOwnerWithoutCollege = session?.role === 'OWNER' && !session?.collegeId

  const [colleges, setColleges] = useState([])
  const [selectedCollegeId, setSelectedCollegeId] = useState(
    session?.collegeId ? String(session.collegeId) : ''
  )
  const [routes, setRoutes] = useState([])
  const [filterRouteId, setFilterRouteId] = useState('')
  const [announcements, setAnnouncements] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [titleTa, setTitleTa] = useState('')
  const [bodyTa, setBodyTa] = useState('')
  const [routeId, setRouteId] = useState('')
  const [severity, setSeverity] = useState('INFO')
  const [expiryDays, setExpiryDays] = useState(String(DEFAULT_EXPIRY_DAYS))

  const [confirmState, setConfirmState] = useState(null)

  useEffect(() => {
    if (!isOwnerWithoutCollege) return
    listColleges()
      .then((data) => {
        const items = Array.isArray(data) ? data : []
        setColleges(items)
        if (!selectedCollegeId && items.length > 0) {
          setSelectedCollegeId(String(items[0].id))
        }
      })
      .catch(() => {})
  }, [isOwnerWithoutCollege, selectedCollegeId])

  const loadData = useCallback(async () => {
    const cid = selectedCollegeId ? Number(selectedCollegeId) : undefined
    if (isOwnerWithoutCollege && !cid) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [routeList, page] = await Promise.all([
        listRoutes(cid),
        listAnnouncements({
          collegeId: cid,
          routeId: filterRouteId ? Number(filterRouteId) : undefined,
          page: 0,
          size: 50,
        }),
      ])
      setRoutes(Array.isArray(routeList) ? routeList : [])
      setAnnouncements(Array.isArray(page?.content) ? page.content : [])
    } catch (err) {
      toast.error(err.message || 'Failed to load announcements')
    } finally {
      setLoading(false)
    }
  }, [selectedCollegeId, filterRouteId, isOwnerWithoutCollege, toast])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadData])

  const handlePrepareSubmit = async (e) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) {
      toast.error('Title and message are required')
      return
    }
    const cid = selectedCollegeId ? Number(selectedCollegeId) : undefined
    const rid = routeId ? Number(routeId) : undefined
    try {
      const resp = await getAnnouncementRecipientCount({ collegeId: cid, routeId: rid })
      setConfirmState({ count: resp?.count ?? 0 })
    } catch (err) {
      toast.error(err.message || 'Could not calculate recipient count')
    }
  }

  const handleConfirmSend = async () => {
    setSubmitting(true)
    const cid = selectedCollegeId ? Number(selectedCollegeId) : undefined
    const days = Math.min(30, Math.max(1, Number(expiryDays) || DEFAULT_EXPIRY_DAYS))
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()

    try {
      await createAnnouncement({
        collegeId: cid,
        routeId: routeId ? Number(routeId) : null,
        title: title.trim(),
        body: body.trim(),
        titleTa: titleTa.trim() || null,
        bodyTa: bodyTa.trim() || null,
        severity,
        expiresAt,
      })
      toast.success('Announcement sent')
      setTitle('')
      setBody('')
      setTitleTa('')
      setBodyTa('')
      setRouteId('')
      setSeverity('INFO')
      setExpiryDays(String(DEFAULT_EXPIRY_DAYS))
      setConfirmState(null)
      loadData()
    } catch (err) {
      toast.error(err.message || 'Failed to send announcement')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteAnnouncement(id)
      toast.success('Announcement deleted')
      loadData()
    } catch (err) {
      toast.error(err.message || 'Failed to delete announcement')
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Announcements
          </h1>
          <p className="text-body-md text-light-on-surface-muted mt-1">
            Post route changes and transport notices to students.
          </p>
        </div>

        {isOwnerWithoutCollege ? (
          <select
            aria-label="College"
            value={selectedCollegeId}
            onChange={(e) => setSelectedCollegeId(e.target.value)}
            className="rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 text-body-md"
          >
            {colleges.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <form
        onSubmit={handlePrepareSubmit}
        className="rounded-xl border border-light-outline-variant bg-light-surface-card p-5 space-y-4"
      >
        <h2 className="font-headline text-title-md text-light-on-surface">
          New Announcement
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1">
            <span className="font-label text-label-md text-light-on-surface-muted">
              Audience
            </span>
            <select
              aria-label="Audience"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
            >
              <option value="">Whole college</option>
              {routes.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-label text-label-md text-light-on-surface-muted">
              Severity
            </span>
            <select
              aria-label="Severity"
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
            >
              <option value="INFO">Info</option>
              <option value="WARNING">Warning</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-label text-label-md text-light-on-surface-muted">
              Expires in (days)
            </span>
            <input
              type="number"
              min={1}
              max={30}
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between">
            <span className="font-label text-label-md text-light-on-surface-muted">
              Title (English)
            </span>
            <span className="text-label-sm text-light-on-surface-muted">
              {title.length}/{MAX_TITLE}
            </span>
          </div>
          <input
            type="text"
            maxLength={MAX_TITLE}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Route 3 morning pickup shifted"
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between">
            <span className="font-label text-label-md text-light-on-surface-muted">
              Message (English)
            </span>
            <span className="text-label-sm text-light-on-surface-muted">
              {body.length}/{MAX_BODY}
            </span>
          </div>
          <textarea
            maxLength={MAX_BODY}
            rows={3}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Plain text notice for students..."
            className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
          />
        </label>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="font-label text-label-md text-light-on-surface-muted">
                Title (Tamil, optional)
              </span>
              <span className="text-label-sm text-light-on-surface-muted">
                {titleTa.length}/{MAX_TITLE}
              </span>
            </div>
            <input
              type="text"
              maxLength={MAX_TITLE}
              value={titleTa}
              onChange={(e) => setTitleTa(e.target.value)}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="font-label text-label-md text-light-on-surface-muted">
                Message (Tamil, optional)
              </span>
              <span className="text-label-sm text-light-on-surface-muted">
                {bodyTa.length}/{MAX_BODY}
              </span>
            </div>
            <textarea
              maxLength={MAX_BODY}
              rows={2}
              value={bodyTa}
              onChange={(e) => setBodyTa(e.target.value)}
              className="w-full rounded-lg border border-light-outline-variant bg-light-surface px-3 py-2 text-body-md"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={submitting}>
            Send announcement
          </Button>
        </div>
      </form>

      {confirmState ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-card p-6 space-y-4 border border-light-outline-variant">
            <h3 className="font-headline text-title-md text-light-on-surface">
              Confirm announcement
            </h3>
            <p className="text-body-md text-light-on-surface-muted">
              This will notify {confirmState.count} students.
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => setConfirmState(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button onClick={handleConfirmSend} disabled={submitting}>
                {submitting ? 'Sending...' : 'Confirm & send'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <section className="rounded-xl border border-light-outline-variant bg-light-surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-headline text-title-md text-light-on-surface">
            Sent announcements
          </h2>
          <select
            aria-label="Filter by route"
            value={filterRouteId}
            onChange={(e) => setFilterRouteId(e.target.value)}
            className="rounded-lg border border-light-outline-variant bg-light-surface px-3 py-1.5 text-body-sm"
          >
            <option value="">All routes</option>
            {routes.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="text-body-md text-light-on-surface-muted">Loading...</p>
        ) : announcements.length === 0 ? (
          <p className="text-body-md text-light-on-surface-muted">
            No announcements yet.
          </p>
        ) : (
          <ul className="divide-y divide-light-outline-variant">
            {announcements.map((a) => (
              <li key={a.id} className="py-4 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-label text-title-sm text-light-on-surface">
                      {a.title}
                    </span>
                    <Badge variant={a.severity === 'WARNING' ? 'primary' : 'live'}>
                      {a.severity}
                    </Badge>
                    <Badge variant="default">
                      {a.routeName || 'Whole college'}
                    </Badge>
                    {a.expired ? <Badge variant="default">Expired</Badge> : null}
                  </div>
                  <p className="text-body-md text-light-on-surface-muted whitespace-pre-wrap">
                    {a.body}
                  </p>
                  {a.titleTa ? (
                    <p className="text-body-sm text-light-on-surface-muted">
                      TA: {a.titleTa} — {a.bodyTa}
                    </p>
                  ) : null}
                  <p className="text-label-sm text-light-on-surface-muted">
                    Created {formatDateTime(a.createdAt)} · Expires{' '}
                    {formatDateTime(a.expiresAt)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDelete(a.id)}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
