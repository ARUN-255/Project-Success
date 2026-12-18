export const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(
  /\/+$/,
  ""
);
export const REQUEST_TIMEOUT_MS = 10000;
