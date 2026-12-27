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

  return (
    <aside className="w-[76px] xl:w-[244px] shrink-0 min-h-screen bg-[#0D1318] border-r border-[#1E2832] flex flex-col justify-between gap-6 transition-all duration-state-change">
      <div className="flex flex-col">
        <div className="h-[64px] px-3 xl:px-5 border-b border-[#1E2832] flex items-center justify-center xl:justify-start">
          <span className="hidden xl:inline font-headline text-lg font-bold text-white tracking-tight">
            My Bus Admin
          </span>
          <span className="xl:hidden font-headline text-sm font-bold text-white tracking-tight">
            MBA
          </span>
        </div>

        <nav aria-label="Main navigation" className="flex flex-col py-2">
          {NAV_ITEMS.filter((item) => !item.ownerOnly || session?.role === 'OWNER').map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              title={item.label}
              className={({ isActive }) =>
                [
                  'flex items-center justify-center xl:justify-start gap-3 px-3 xl:px-5 py-3 rounded-none font-label text-sm transition-colors duration-150 border-l-2',
                  isActive
                    ? 'bg-[#22C55E]/12 text-[#4ADE80] border-l-[#22C55E] font-semibold'
                    : 'text-slate-400 border-l-transparent hover:bg-[#141D25] hover:text-white',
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

      <div className="hidden xl:flex items-center justify-center gap-2 mx-4 mb-4 px-3 py-2 rounded-none bg-[#11171D] border border-[#1E2832]">
        <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
        <span className="text-[11px] font-bold tracking-widest uppercase text-[#4ADE80]">
          Live
        </span>
      </div>
    </aside>
  )
}
