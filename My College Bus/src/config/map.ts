export const MAP_KEY = (process.env.EXPO_PUBLIC_MAP_KEY ?? "").trim();
export const HAS_MAP_KEY = MAP_KEY.length > 0;

export const MAP_STYLE_URL: string | null = HAS_MAP_KEY
  ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAP_KEY}`
  : null;
