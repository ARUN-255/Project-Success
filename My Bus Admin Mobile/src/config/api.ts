export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(
  /\/+$/,
  ""
);
export const REQUEST_TIMEOUT_MS = 10000;
