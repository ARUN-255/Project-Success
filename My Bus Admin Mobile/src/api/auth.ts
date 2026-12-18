import { apiRequest } from "./client";

export type AdminLoginRequest = {
  email: string;
  password: string;
};

export type AdminLoginResponse = {
  token: string;
  adminId: number;
  name: string;
  email: string;
  role: string;
  collegeId?: number;
};

/**
 * Stub for POST /api/v1/auth/admin/login.
 * Wire into the login screen when implementing features.
 */
export function loginAdmin(
  payload: AdminLoginRequest
): Promise<AdminLoginResponse> {
  return apiRequest<AdminLoginResponse>("/api/v1/auth/admin/login", {
    method: "POST",
    body: payload,
  });
}
