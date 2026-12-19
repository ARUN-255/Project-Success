export type StoredStudent = {
  studentId: number;
  name: string;
  email: string;
};

const TOKEN_KEY = "my_college_bus_web_token";
const STUDENT_KEY = "my_college_bus_web_student";
const LANG_KEY = "my_college_bus_web_lang";
const SESSION_NOTICE_KEY = "my_college_bus_web_notice";

let memoryToken: string | null = null;
let memoryStudent: StoredStudent | null = null;

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function emitUnauthorized(): void {
  clearSession();
  setSessionNotice("expired");
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const stored = window.localStorage.getItem(TOKEN_KEY);
    memoryToken = stored;
    return stored;
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage quota/privacy mode errors; token remains in memory.
  }
}

export function getStoredStudent(): StoredStudent | null {
  if (memoryStudent) return memoryStudent;
  try {
    const raw = window.localStorage.getItem(STUDENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredStudent;
    memoryStudent = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function setStoredStudent(student: StoredStudent): void {
  memoryStudent = student;
  try {
    window.localStorage.setItem(STUDENT_KEY, JSON.stringify(student));
  } catch {
    // Ignore storage errors.
  }
}

export function clearSession(): void {
  memoryToken = null;
  memoryStudent = null;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(STUDENT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function getSavedLanguage(): "en" | "ta" | null {
  try {
    const val = window.localStorage.getItem(LANG_KEY);
    return val === "en" || val === "ta" ? val : null;
  } catch {
    return null;
  }
}

export function saveLanguage(lang: "en" | "ta"): void {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage errors.
  }
}

export function setSessionNotice(notice: "expired" | null): void {
  try {
    if (notice) {
      window.sessionStorage.setItem(SESSION_NOTICE_KEY, notice);
    } else {
      window.sessionStorage.removeItem(SESSION_NOTICE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

export function consumeSessionNotice(): "expired" | null {
  try {
    const val = window.sessionStorage.getItem(SESSION_NOTICE_KEY);
    window.sessionStorage.removeItem(SESSION_NOTICE_KEY);
    return val === "expired" ? "expired" : null;
  } catch {
    return null;
  }
}
