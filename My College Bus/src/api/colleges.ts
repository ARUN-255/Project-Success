import { apiRequest } from "./client";

export type College = {
  id: number;
  name: string;
  emailDomain: string;
};

export function getColleges(): Promise<College[]> {
  return apiRequest<College[]>("/api/v1/colleges");
}