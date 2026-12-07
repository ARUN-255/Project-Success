import { apiRequest } from "./client";

export type StudentLookupResponse = {
  lookupToken: string;
  studentId: number;
  regNo: string;
  name: string;
  address: string | null;
  emailDomain: string;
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