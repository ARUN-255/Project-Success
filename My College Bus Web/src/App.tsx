import { type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { BottomNav } from "./components/BottomNav";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LanguageProvider } from "./i18n";
import { BugReport } from "./routes/BugReport";
import { College } from "./routes/College";
import { Confirm } from "./routes/Confirm";
import { Details } from "./routes/Details";
import { Announcements } from "./routes/Announcements";
import { Home } from "./routes/Home";
import { Login } from "./routes/Login";
import { NotFound } from "./routes/NotFound";
import { Privacy } from "./routes/Privacy";
import { Profile } from "./routes/Profile";
import { Terms } from "./routes/Terms";
import { RouteSelect } from "./routes/RouteSelect";
import { Schedule } from "./routes/Schedule";
import { Splash } from "./routes/Splash";
import { StopSelect } from "./routes/StopSelect";
import { Track } from "./routes/Track";

function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/college" replace />;
  }
  return (
    <>
      <BottomNav />
      {children}
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Splash />} />
      <Route path="/college" element={<College />} />
      <Route path="/details" element={<Details />} />
      <Route path="/confirm" element={<Confirm />} />
      <Route path="/login" element={<Login />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />

      <Route
        path="/route"
        element={
          <RequireAuth>
            <RouteSelect />
          </RequireAuth>
        }
      />
      <Route
        path="/stop"
        element={
          <RequireAuth>
            <StopSelect />
          </RequireAuth>
        }
      />
      <Route
        path="/home"
        element={
          <RequireAuth>
            <Home />
          </RequireAuth>
        }
      />
      <Route
        path="/announcements"
        element={
          <RequireAuth>
            <Announcements />
          </RequireAuth>
        }
      />
      <Route
        path="/track"
        element={
          <RequireAuth>
            <Track />
          </RequireAuth>
        }
      />
      <Route
        path="/schedule"
        element={
          <RequireAuth>
            <Schedule />
          </RequireAuth>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <Profile />
          </RequireAuth>
        }
      />
      <Route
        path="/bug-report"
        element={
          <RequireAuth>
            <BugReport />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
