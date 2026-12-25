import { Link, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/authContextValue'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const { session, logout } = useAuth()
  const location = useLocation()
  const isDarkPage = location.pathname === '/dashboard'

  return (
    <div className={`min-h-screen flex ${isDarkPage ? 'bg-[#080C10] text-slate-100' : 'bg-light-surface text-light-on-surface'}`}>
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[68px] bg-[#0D1318] border-b border-[#1E2832] px-6 xl:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#131B22] border border-[#222D37] text-xs font-medium text-slate-300 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
              Transport Office Portal
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-[#222D37] bg-[#131B22]">
              <div className="w-7 h-7 rounded-full bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/30 flex items-center justify-center font-label text-xs font-bold">
                {(session?.displayName || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-label text-xs font-medium text-white max-w-[180px] truncate">
                  {session?.displayName || session?.email || 'Admin'}
                </span>
                {session?.role ? (
                  <span className="px-2 py-0.5 rounded bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/30 text-[10px] font-bold tracking-wider">
                    {session.role}
                  </span>
                ) : null}
              </div>
            </div>

            <Link
              to="/change-password"
              className="font-label text-xs font-medium text-slate-400 hover:text-[#4ADE80] transition whitespace-nowrap"
            >
              Password
            </Link>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131B22] hover:bg-[#1A242D] border border-[#222D37] text-xs font-medium text-slate-200 transition whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
              Log out
            </button>
          </div>
        </header>

        <main className="p-6 xl:p-8 flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
