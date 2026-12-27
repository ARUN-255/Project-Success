import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../context/authContextValue'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const { session, logout } = useAuth()
  return (
    <div className="min-h-screen flex bg-[#080C10] text-slate-100">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[64px] bg-[#0D1318] border-b border-[#1E2832] px-6 xl:px-8 flex items-center justify-end gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-[2px] border border-[#222D37] bg-[#131B22]">
            <div className="w-6 h-6 rounded-[2px] bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/30 flex items-center justify-center font-label text-xs font-bold">
              {(session?.displayName || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-label text-xs font-medium text-white max-w-[180px] truncate">
                {session?.displayName || session?.email || 'Admin'}
              </span>
              {session?.role ? (
                <span className="px-1.5 py-0.5 rounded-[1px] bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/30 text-[10px] font-bold tracking-wider">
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#131B22] hover:bg-[#1A242D] border border-[#222D37] text-xs font-medium text-slate-200 transition whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">logout</span>
            Log out
          </button>
        </header>

        <main className="p-6 xl:p-8 flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
