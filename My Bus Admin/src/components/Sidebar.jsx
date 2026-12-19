import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/authContextValue'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/routes', label: 'Routes and stops', icon: 'alt_route' },
  { to: '/buses', label: 'Buses', icon: 'directions_bus' },
  { to: '/drivers', label: 'Drivers', icon: 'badge' },
  { to: '/students', label: 'Students', icon: 'school' },
  { to: '/requests', label: 'Requests', icon: 'notifications_active' },
  { to: '/announcements', label: 'Announcements', icon: 'campaign' },
  { to: '/trips', label: 'Trip log', icon: 'route' },
  { to: '/run-dates', label: 'Run dates', icon: 'calendar_month' },
  { to: '/activity-log', label: 'Activity log', icon: 'history', ownerOnly: true },
  { to: '/report-bug', label: 'Bug reports', icon: 'bug_report' },
]

export default function Sidebar() {
  const { session } = useAuth()
  const portalBadge = session?.role === 'OWNER'
    ? 'Bronzera Owner'
    : session?.collegeId
      ? `College #${session.collegeId}`
      : 'Transport Office'

  return (
    <aside className="w-[80px] xl:w-[260px] shrink-0 min-h-screen bg-light-surface-card border-r border-light-outline-variant p-3 xl:p-4 flex flex-col justify-between gap-6 transition-all duration-state-change">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center xl:items-start gap-3 px-1 xl:px-2 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-sunrise-orange via-sunrise-amber to-sunrise-gold flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(255,90,31,0.35)] shrink-0">
              <span
                className="material-symbols-outlined text-[22px] text-light-on-surface"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                directions_bus
              </span>
            </div>
            <span className="hidden xl:inline font-headline text-title-lg text-light-on-surface">
              My Bus Admin
            </span>
          </div>

          <div className="hidden xl:inline-flex px-3 py-1.5 rounded-badge bg-light-primary-container border border-light-warm-border text-light-on-primary-container font-label text-label-md w-fit">
            {portalBadge}
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {NAV_ITEMS.filter((item) => !item.ownerOnly || session?.role === 'OWNER').map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              title={item.label}
              className={({ isActive }) =>
                [
                  'flex items-center justify-center xl:justify-start gap-3 px-3 xl:px-3.5 py-2.5 rounded-lg font-label text-body-md transition-colors duration-state-change',
                  isActive
                    ? 'bg-live-container text-live'
                    : 'text-light-on-surface-muted hover:bg-light-surface-container hover:text-light-on-surface',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className="material-symbols-outlined text-[20px] shrink-0"
                    style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span className="hidden xl:inline truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </aside>
  )
}
