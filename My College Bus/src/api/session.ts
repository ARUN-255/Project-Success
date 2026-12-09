import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "my_college_bus_token";
const STUDENT_KEY = "my_college_bus_student";

export type StudentSession = {
  studentId: number;
  name: string;
  email: string;
  regNo?: string;
  collegeName?: string;
  shareLocationAllowed?: boolean;
};

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function getStudent(): Promise<StudentSession | null> {
  const raw = await SecureStore.getItemAsync(STUDENT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StudentSession;
  } catch {
    return null;
  }
}

export async function saveSession(
  token: string,
  student: StudentSession
): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(STUDENT_KEY, JSON.stringify(student));
}

export async function updateStudentSession(
  patch: Partial<StudentSession>
): Promise<void> {
  const current = await getStudent();
  if (!current) return;
  await SecureStore.setItemAsync(
    STUDENT_KEY,
    JSON.stringify({ ...current, ...patch })
  );
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(STUDENT_KEY);
}
