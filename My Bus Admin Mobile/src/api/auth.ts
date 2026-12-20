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

export type RequestAccessPayload = {
  inviteCode: string;
  email: string;
  name: string;
  password: string;
};

export function loginAdmin(
  payload: AdminLoginRequest
): Promise<AdminLoginResponse> {
  return apiRequest<AdminLoginResponse>("/api/v1/auth/admin/login", {
    method: "POST",
    body: payload,
  });
}

export function requestAdminAccess(
  payload: RequestAccessPayload
): Promise<{ id: number; status: string }> {
  return apiRequest<{ id: number; status: string }>(
    "/api/v1/auth/admin/request-access",
    {
      method: "POST",
      body: payload,
    }
  );
}
