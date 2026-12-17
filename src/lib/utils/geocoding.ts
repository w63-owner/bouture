const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;

export interface GeocodingResult {
  id: string;
  placeName: string;
  text: string;
  center: [number, number]; // [lng, lat]
  context: string;
}

/** Filtre les segments de contexte inutiles (IANA timezone, codes pays seuls…) */
function cleanContextSegment(text: string): boolean {
  // Ex: "Europe/Paris", "America/New_York"
  if (/^[A-Z][a-z]+\/[A-Z]/.test(text)) return false;
  // Code ISO à 2 lettres seul (ex: "FR")
  if (/^[A-Z]{2}$/.test(text)) return false;
  return true;
}

/** Formate un label lisible à partir d'un résultat de géocodage */
export function formatGeocodingLabel(result: GeocodingResult): string {
  return result.placeName || result.text;
}

/** Reverse geocoding : retourne un label lisible à partir de coordonnées */
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  if (!MAPTILER_KEY) return null;
  const url = `https://api.maptiler.com/geocoding/${lng},${lat}.json?key=${MAPTILER_KEY}&language=fr&limit=1`;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = await res.json();
    const feature = data.features?.[0];
    if (!feature) return null;

    // Préférer la ville (locality/place) du contexte
    const context: { text: string }[] = feature.context ?? [];
    const cleanContext = context.map((c) => c.text).filter(cleanContextSegment);

    // Si le premier segment de contexte est dispo, l'utiliser (souvent la commune)
    if (cleanContext.length > 0) return cleanContext[0];

    // Fallback : nom du feature
    return feature.text ?? null;
  } catch {
    return null;
  }
}

export async function geocodeSearch(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodingResult[]> {
  if (!query.trim() || !MAPTILER_KEY) return [];

  const encoded = encodeURIComponent(query.trim());
  const url = `https://api.maptiler.com/geocoding/${encoded}.json?key=${MAPTILER_KEY}&language=fr&limit=5`;

  const res = await fetch(url, { signal });

  if (!res.ok) {
    throw new Error(`Geocoding request failed: ${res.status}`);
  }

  const data = await res.json();

  return (data.features ?? []).map(
    (f: {
      id: string;
      place_name: string;
      text: string;
      address?: string;
      center: [number, number];
      context?: { text: string }[];
    }) => ({
      id: f.id,
      placeName: f.place_name.replace(/, [^,]+$/, ""),
      text: f.address ? `${f.address} ${f.text}` : f.text,
      center: f.center,
      context: (f.context ?? []).map((c) => c.text).filter(cleanContextSegment).join(", "),
    }),
  );
}

const RECENT_KEY = "bouture_recent_searches";
const MAX_RECENT = 5;

export interface RecentSearch {
  label: string;
  center: [number, number];
}

export function getRecentSearches(): RecentSearch[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(search: RecentSearch) {
  const existing = getRecentSearches().filter(
    (s) => s.label !== search.label,
  );
  const updated = [search, ...existing].slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
}
