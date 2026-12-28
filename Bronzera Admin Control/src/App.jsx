import { useState } from 'react'
import Sidebar from './components/Sidebar'
import { clearSession, getSession } from './services/api'
import AccessRequestsPage from './pages/AccessRequestsPage'
import ActivityLogPage from './pages/ActivityLogPage'
import AdminsPage from './pages/AdminsPage'
import CollegesPage from './pages/CollegesPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import OperationsPage from './pages/OperationsPage'

export default function App() {
  const [session, setSession] = useState(() => getSession())
  const [active, setActive] = useState('dashboard')

  if (!session) {
    return <LoginPage onLogin={setSession} />
  }

  function handleLogout() {
    clearSession()
    setSession(null)
  }

  return (
    <div className="min-h-screen flex bg-[#080C10]">
      <Sidebar active={active} onNavigate={setActive} onLogout={handleLogout} email={session.email} />
      <main className="flex-1 min-w-0">
        {active === 'dashboard' && <HomePage />}
        {active === 'colleges' && <CollegesPage />}
        {active === 'admins' && <AdminsPage />}
        {active === 'access-requests' && <AccessRequestsPage />}
        {active === 'operations' && <OperationsPage />}
        {active === 'activity-log' && <ActivityLogPage />}
      </main>
    </div>
  )
}
