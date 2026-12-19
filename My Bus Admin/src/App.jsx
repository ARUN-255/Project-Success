import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import ProtectedRoute from './components/ProtectedRoute'
import { ToastProvider } from './components/ui/Toast'
import { AuthProvider } from './context/AuthContext'
import ActivityLogPage from './pages/ActivityLogPage'
import AnnouncementsPage from './pages/AnnouncementsPage'
import BusesPage from './pages/BusesPage'
import ChangePasswordPage from './pages/ChangePasswordPage'
import DashboardPage from './pages/DashboardPage'
import DriversPage from './pages/DriversPage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import ReportBugPage from './pages/ReportBugPage'
import RequestsPage from './pages/RequestsPage'
import RoutesPage from './pages/RoutesPage'
import RunDatesPage from './pages/RunDatesPage'
import StudentsPage from './pages/StudentsPage'
import TripLogPage from './pages/TripLogPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/buses" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/routes" element={<RoutesPage />} />
        <Route path="/buses" element={<BusesPage />} />
        <Route path="/drivers" element={<DriversPage />} />
        <Route path="/students" element={<StudentsPage />} />
        <Route path="/requests" element={<RequestsPage />} />
        <Route path="/announcements" element={<AnnouncementsPage />} />
        <Route path="/trips" element={<TripLogPage />} />
        <Route path="/activity-log" element={<ActivityLogPage />} />
        <Route path="/run-dates" element={<RunDatesPage />} />
        <Route path="/report-bug" element={<ReportBugPage />} />
        <Route path="/change-password" element={<ChangePasswordPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  )
}
