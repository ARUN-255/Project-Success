import { apiRequest, getDeviceId, saveAuth } from "./client";

export type DriverLoginResponse = {
  token: string;
  driverId: number;
  name: string;
  mustChangePassword: boolean;
};

export async function sendDriverOtp(email: string): Promise<void> {
  await apiRequest<void>("/api/v1/auth/driver/send-otp", {
    method: "POST",
    body: { email },
  });
}

export async function verifyDriverOtp(
  email: string,
  code: string
): Promise<DriverLoginResponse> {
  const deviceId = await getDeviceId();
  const res = await apiRequest<DriverLoginResponse>(
    "/api/v1/auth/driver/verify-otp",
    {
      method: "POST",
      body: { email, code, deviceId },
    }
  );
  await saveAuth(res.token, { driverId: res.driverId, name: res.name });
  return res;
}

export async function loginDriverGoogle(
  idToken: string
): Promise<DriverLoginResponse> {
  const deviceId = await getDeviceId();
  const res = await apiRequest<DriverLoginResponse>(
    "/api/v1/auth/driver/google",
    {
      method: "POST",
      body: { idToken, deviceId },
    }
  );
  await saveAuth(res.token, { driverId: res.driverId, name: res.name });
  return res;
}
export async function deleteDriverAccount(payload: {
  password?: string;
  googleIdToken?: string;
  otpCode?: string;
}): Promise<{ deleted: boolean; graceDays: number; deletedAt: string }> {
  return apiRequest("/api/v1/me/account", {
    method: "DELETE",
    auth: true,
    body: payload,
  });
}

export async function loginDriverPassword(
  loginId: string,
  password: string
): Promise<DriverLoginResponse> {
  const deviceId = await getDeviceId();
  const res = await apiRequest<DriverLoginResponse>(
    "/api/v1/auth/driver/login",
    {
      method: "POST",
      body: { loginId: loginId.trim(), password, deviceId },
    }
  );
  await saveAuth(res.token, { driverId: res.driverId, name: res.name });
  return res;
}

export async function changeDriverPassword(payload: {
  dob: string;
  oldPassword: string;
  newPassword: string;
}): Promise<void> {
  await apiRequest<void>("/api/v1/auth/driver/change-password", {
    method: "POST",
    auth: true,
    body: payload,
  });
}
