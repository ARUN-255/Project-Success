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
  { to: '/report-bug', label: 'Bug reports', icon: 'bug_report', ownerOnly: true },
]

export default function Sidebar() {
  const { session } = useAuth()
  const portalBadge = session?.role === 'OWNER'
    ? 'Bronzera Owner'
    : session?.collegeId
      ? `College #${session.collegeId}`
      : 'Transport Office'

  return (
    <aside className="w-[76px] xl:w-[248px] shrink-0 min-h-screen bg-[#0D1318] border-r border-[#1E2832] p-3 xl:p-4 flex flex-col justify-between gap-6 transition-all duration-state-change">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center xl:items-start gap-3 px-1 xl:px-2 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#22C55E] flex items-center justify-center shadow-[0_0_20px_rgba(34,197,94,0.28)] shrink-0">
              <svg viewBox="0 0 48 48" className="w-6 h-6" fill="none" aria-hidden="true">
                <path d="M24 6c-3 0-5.4 2.4-5.4 5.2 0 3.8 5.4 8.8 5.4 8.8s5.4-5 5.4-8.8C29.4 8.4 27 6 24 6Zm0 7.2a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z" fill="#052010" />
                <rect x="11" y="21" width="26" height="16" rx="4.5" fill="#052010" />
                <rect x="15" y="24.5" width="18" height="6.5" rx="1.8" fill="#22C55E" />
                <circle cx="16" cy="34" r="1.5" fill="#22C55E" />
                <circle cx="32" cy="34" r="1.5" fill="#22C55E" />
              </svg>
            </div>
            <span className="hidden xl:inline font-headline text-base font-bold text-white tracking-tight">
              My Bus Admin
            </span>
          </div>

          <div className="hidden xl:inline-flex px-2.5 py-1 rounded-md bg-[#131B22] border border-[#222D37] text-[#4ADE80] font-label text-xs w-fit">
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
                  'flex items-center justify-center xl:justify-start gap-3 px-3 xl:px-3.5 py-2.5 rounded-lg font-label text-sm transition-all duration-150',
                  isActive
                    ? 'bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/30 font-semibold'
                    : 'text-slate-400 border border-transparent hover:bg-[#151E26] hover:text-white',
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

      <div className="hidden xl:flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#11171D] border border-[#1E2832]">
        <span className="text-[10px] font-semibold tracking-widest uppercase text-slate-400">
          Telemetry
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-[#4ADE80]">
          <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
          Live
        </span>
      </div>
    </aside>
  )
}
