import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '../context/authContextValue'
import Sidebar from './Sidebar'
import Badge from './ui/Badge'
import Button from './ui/Button'

export default function AppLayout() {
  const { session, logout } = useAuth()

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-[72px] bg-light-surface-card border-b border-light-outline-variant px-6 xl:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-label text-label-md text-light-on-surface-muted truncate">
              Transport Office Portal
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5 pl-2.5 pr-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface">
              <div className="w-7 h-7 rounded-full bg-light-primary-container text-light-on-primary-container flex items-center justify-center font-label text-label-sm">
                {(session?.displayName || 'A').charAt(0).toUpperCase()}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-label text-label-md text-light-on-surface max-w-[200px] truncate">
                  {session?.displayName || session?.email || 'Admin'}
                </span>
                {session?.role ? (
                  <Badge variant={session.role === 'OWNER' ? 'primary' : 'live'} className="py-0.5 px-2 text-label-sm">
                    {session.role}
                  </Badge>
                ) : null}
              </div>
            </div>

            <Link
              to="/change-password"
              className="font-label text-label-md text-light-on-surface-muted hover:text-live hover:underline whitespace-nowrap"
            >
              Password
            </Link>

            <Button variant="secondary" size="sm" icon="logout" onClick={logout}>
              Log out
            </Button>
          </div>
        </header>

        <main className="p-6 xl:p-8 flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
