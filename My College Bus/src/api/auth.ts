import { apiRequest } from "./client";

export type StudentLookupResponse = {
  lookupToken: string;
  studentId: number;
  regNo: string;
  name: string;
  address: string | null;
  emailDomain: string;
};

export type StudentLoginResponse = {
  token: string;
  studentId: number;
  name: string;
  email: string;
};

export function studentLookup(
  collegeId: number,
  regNo: string,
  dob: string
): Promise<StudentLookupResponse> {
  return apiRequest<StudentLookupResponse>("/api/v1/auth/student/lookup", {
    method: "POST",
    body: { collegeId, regNo, dob },
  });
}

export function sendStudentOtp(
  lookupToken: string,
  email: string
): Promise<void> {
  return apiRequest<void>("/api/v1/auth/student/send-otp", {
    method: "POST",
    body: { lookupToken, email },
  });
}

export function verifyStudentOtp(
  lookupToken: string,
  email: string,
  code: string
): Promise<StudentLoginResponse> {
  return apiRequest<StudentLoginResponse>("/api/v1/auth/student/verify-otp", {
    method: "POST",
    body: { lookupToken, email, code },
  });
}

export function studentGoogleLogin(
  lookupToken: string,
  idToken: string
): Promise<StudentLoginResponse> {
  return apiRequest<StudentLoginResponse>("/api/v1/auth/student/google", {
    method: "POST",
    body: { lookupToken, idToken },
  });
}