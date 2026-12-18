const TOKEN_KEY = "my_college_bus_web_token";

let memoryToken: string | null = null;

/**
 * Keeps auth tokens in memory + sessionStorage only (never localStorage).
 */
export function getToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    const stored = window.sessionStorage.getItem(TOKEN_KEY);
    memoryToken = stored;
    return stored;
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  memoryToken = token;
  try {
    window.sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage quota/privacy mode errors; token remains in memory.
  }
}

export function clearSession(): void {
  memoryToken = null;
  try {
    window.sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
}
