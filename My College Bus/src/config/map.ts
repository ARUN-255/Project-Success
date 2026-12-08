const MAP_KEY = process.env.EXPO_PUBLIC_MAP_KEY ?? "";

export const MAP_STYLE_URL = MAP_KEY
  ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAP_KEY}`
  : "https://demotiles.maplibre.org/style.json";