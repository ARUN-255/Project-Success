import { apiRequest, saveAuth } from "./client";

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
  code: string,
  deviceId?: string
): Promise<DriverLoginResponse> {
  const res = await apiRequest<DriverLoginResponse>(
    "/api/v1/auth/driver/verify-otp",
    {
      method: "POST",
      body: { email, code, deviceId: deviceId ?? "android-device" },
    }
  );
  await saveAuth(res.token, { driverId: res.driverId, name: res.name });
  return res;
}

export async function loginDriverGoogle(
  idToken: string,
  deviceId?: string
): Promise<DriverLoginResponse> {
  const res = await apiRequest<DriverLoginResponse>(
    "/api/v1/auth/driver/google",
    {
      method: "POST",
      body: { idToken, deviceId: deviceId ?? "android-device" },
    }
  );
  await saveAuth(res.token, { driverId: res.driverId, name: res.name });
  return res;
}