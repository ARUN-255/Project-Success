import { apiRequest } from "./client";

export type ScheduleResponse = {
  id: number;
  routeId: number;
  runDate: string;
  morningStart: string | null;
  morningEnd: string | null;
  eveningStart: string | null;
  eveningEnd: string | null;
  running: boolean;
};

export function getSchedules(
  routeId: number,
  start: string,
  end: string
): Promise<ScheduleResponse[]> {
  return apiRequest<ScheduleResponse[]>(
    `/api/v1/schedules?routeId=${routeId}&start=${start}&end=${end}`,
    { auth: true }
  );
}
