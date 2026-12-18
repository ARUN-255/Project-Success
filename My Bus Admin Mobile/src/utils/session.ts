import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "my_bus_admin_mobile_token";
const ADMIN_KEY = "my_bus_admin_mobile_user";

export type AdminSession = {
  adminId: number;
  name: string;
  email: string;
  role: string;
  collegeId?: number;
};

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const raw = await SecureStore.getItemAsync(ADMIN_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AdminSession;
  } catch {
    return null;
  }
}

export async function saveSession(
  token: string,
  admin: AdminSession
): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(ADMIN_KEY, JSON.stringify(admin));
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(ADMIN_KEY);
}
