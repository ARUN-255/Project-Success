import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  College,
  RouteItem,
  StudentLoginResponse,
  StudentLookupResponse,
  TripType,
} from "../api/endpoints";
import { logoutAllDevices } from "../api/endpoints";
import {
  clearSession,
  consumeSessionNotice,
  getStoredStudent,
  getToken,
  onUnauthorized,
  setStoredStudent,
  setToken,
  type StoredStudent,
} from "../utils/session";

type AuthContextValue = {
  isAuthenticated: boolean;
  student: StoredStudent | null;
  sessionNotice: "expired" | null;
  clearSessionNotice: () => void;
  selectedCollege: College | null;
  setSelectedCollege: (college: College | null) => void;
  lookupData: StudentLookupResponse | null;
  setLookupData: (data: StudentLookupResponse | null) => void;
  selectedTrip: TripType;
  setSelectedTrip: (trip: TripType) => void;
  selectedRoute: RouteItem | null;
  setSelectedRoute: (route: RouteItem | null) => void;
  completeLogin: (resp: StudentLoginResponse) => void;
  logout: () => void;
  logoutAll: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [student, setStudent] = useState<StoredStudent | null>(() => getStoredStudent());
  const [sessionNotice, setSessionNotice] = useState<"expired" | null>(() =>
    consumeSessionNotice()
  );

  const [selectedCollege, setSelectedCollege] = useState<College | null>(null);
  const [lookupData, setLookupDataState] = useState<StudentLookupResponse | null>(() => {
    try {
      const raw = window.sessionStorage.getItem("mcb_lookup_data");
      return raw ? (JSON.parse(raw) as StudentLookupResponse) : null;
    } catch {
      return null;
    }
  });
  const setLookupData = useCallback((data: StudentLookupResponse | null) => {
    setLookupDataState(data);
    try {
      if (data) {
        window.sessionStorage.setItem("mcb_lookup_data", JSON.stringify(data));
      } else {
        window.sessionStorage.removeItem("mcb_lookup_data");
      }
    } catch {
      // Ignore storage errors
    }
  }, []);
  const [selectedTrip, setSelectedTrip] = useState<TripType>("MORNING");
  const [selectedRoute, setSelectedRoute] = useState<RouteItem | null>(null);

  useEffect(() => {
    return onUnauthorized(() => {
      setTokenState(null);
      setStudent(null);
      setSessionNotice("expired");
    });
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const completeLogin = useCallback((resp: StudentLoginResponse) => {
    const stored: StoredStudent = {
      studentId: resp.studentId,
      name: resp.name,
      email: resp.email,
    };
    setToken(resp.token);
    setStoredStudent(stored);
    setTokenState(resp.token);
    setStudent(stored);
    setLookupData(null);
    setSessionNotice(null);
  }, [setLookupData]);

  const logout = useCallback(() => {
    clearSession();
    setTokenState(null);
    setStudent(null);
    setLookupData(null);
    setSelectedRoute(null);
  }, [setLookupData]);

  const logoutAll = useCallback(async () => {
    try {
      await logoutAllDevices();
    } finally {
      logout();
    }
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isAuthenticated: Boolean(token),
      student,
      sessionNotice,
      clearSessionNotice,
      selectedCollege,
      setSelectedCollege,
      lookupData,
      setLookupData,
      selectedTrip,
      setSelectedTrip,
      selectedRoute,
      setSelectedRoute,
      completeLogin,
      logout,
      logoutAll,
    }),
    [
      token,
      student,
      sessionNotice,
      clearSessionNotice,
      selectedCollege,
      lookupData,
      setLookupData,
      selectedTrip,
      selectedRoute,
      completeLogin,
      logout,
      logoutAll,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
