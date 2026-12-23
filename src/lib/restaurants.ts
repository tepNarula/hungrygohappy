export interface Restaurant {
  /** Primary key: the Google Maps URL. */
  id: string;
  googleMapsUrl: string;
  /** Optional display name; auto-derived from the URL when missing. */
  name?: string | undefined;
  /** Last imported Google name and originating tracked list (protect custom edits on refresh). */
  gmapsName?: string | undefined;
  sourceListId?: string | undefined;
  visits?: number | undefined;
  lastVisitedAt?: string | undefined;
  /** Individual visit timestamps for rolling visit counts. */
  visitDates?: string[] | undefined;
  city?: string | undefined;
  province?: string | undefined;
  postalCode?: string | undefined;
  country?: string | undefined;
  /** Google feature id ("0x…:0x…") used to look up opening hours. */
  placeId?: string | undefined;
}

export type PlaceMeta = Pick<Restaurant, "city" | "province" | "postalCode" | "country" | "placeId">;

/** Recover Google's feature identifier from canonical place URLs or query-string IDs. */
export function placeIdFromGmapsUrl(link: string): string | undefined {
  // Decode URL-escaped separators while preserving the original value if it is malformed.
  let decoded = link;
  try {
    decoded = decodeURIComponent(link);
  } catch {
    // The feature ID can still be found in the raw URL when another section is malformed.
  }
  // Google uses both the `!1s` path marker and the `ftid` query parameter for feature IDs.
  return decoded.match(/(?:!1s|ftid=)(0x-?[0-9a-f]{1,16}:0x-?[0-9a-f]{1,16})/i)?.[1];
}

/**
 * Best-effort split of a Google formatted address into location fields.
 * "9/3 Alley, Thung Maha Mek, Sathon, Bangkok 10120" → city Sathon, province Bangkok, postal 10120.
 */
export function parseAddress(address: string | undefined | null): PlaceMeta {
  const parts = (address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return {};
  const out: PlaceMeta = {};
  const POSTAL = /^(.*?)\s*\b(\d{3,6}(?:-\d{4})?)$/;
  let idx = parts.length - 1;
  if (!/\d/.test(parts[idx]!) && parts.length >= 3 && POSTAL.test(parts[idx - 1]!)) {
    out.country = parts[idx];
    idx--;
  }
  const m = parts[idx]!.match(POSTAL);
  if (m) {
    if (m[1]) out.province = m[1];
    out.postalCode = m[2];
  } else if (parts.length >= 2) {
    out.province = parts[idx];
  } else {
    return out;
  }
  const cityPart = parts[idx - 1];
  if (cityPart && !/^\d/.test(cityPart) && idx - 1 > 0) out.city = cityPart;
  return out;
}

/** True when any location field contains the filter text (case-insensitive). */
export function matchesLocation(r: Restaurant, filter: string): boolean {
  const q = filter.trim().toLowerCase();
  if (!q) return true;
  return [r.city, r.province, r.postalCode, r.country].some((v) => v?.toLowerCase().includes(q));
}

/**
 * Map location fields to database column names. Only defined fields are included so a
 * partial update (e.g. a place whose address Google omitted) never blanks stored values.
 */
export function locationColumns(r: PlaceMeta): { city?: string; province?: string; postal_code?: string; country?: string } {
  const out: { city?: string; province?: string; postal_code?: string; country?: string } = {};
  if (r.city) out.city = r.city; // City / district segment of the address.
  if (r.province) out.province = r.province; // Province / state segment.
  if (r.postalCode) out.postal_code = r.postalCode; // Postal or ZIP code.
  if (r.country) out.country = r.country; // Country, when Google includes it.
  return out;
}

/** Human-readable "City, Province, Postal, Country" label (skips unknown parts). */
export function locationLabel(r: Restaurant): string {
  return [r.city, r.province, r.postalCode, r.country].filter(Boolean).join(", ");
}

export const DEFAULT_RESTAURANTS: Restaurant[] = [];

/** Rebranded active localStorage key prefix for HungryGoHappy */
export const STORAGE_KEY = "hungrygohappy-restaurants";

/** Legacy localStorage key prefix preserved for seamless backward-compatible migration */
export const LEGACY_STORAGE_KEY = "hungry-roulette-restaurants";

const PLUS_CODE = /\b([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3})\b/i;

/**
 * Clean a raw Google Maps place label into "{placeName} [{plusCode}]":
 * drops the trailing ", address, postal…" part and moves a Plus Code into brackets.
 */
export function formatPlaceName(raw: string): string {
  let text = raw.replace(/\s+/g, " ").trim();
  const code = text.match(PLUS_CODE)?.[1]?.toUpperCase();
  if (code) text = text.replace(PLUS_CODE, " ").replace(/\s+/g, " ").trim();
  const name = (text.split(",")[0] ?? "").trim() || text;
  return code ? (name ? `${name} [${code}]` : `[${code}]`) : name;
}

/** Best-effort restaurant name extraction from a Google Maps URL. */
export function nameFromGmapsUrl(link: string): string | null {
  try {
    const url = new URL(link);
    // /maps/place/Some+Name/...
    const placeMatch = url.pathname.match(/\/place\/([^/]+)/);
    if (placeMatch?.[1]) {
      return formatPlaceName(decodeURIComponent(placeMatch[1].replace(/\+/g, " ")));
    }
    // ?q=Some+Name or ?query=...
    const q = url.searchParams.get("q") ?? url.searchParams.get("query");
    if (q) return formatPlaceName(q);
    return null;
  } catch {
    return null;
  }
}

/** Display name for a restaurant: stored name, else derived from its URL. */
export function displayName(r: Restaurant): string {
  return r.name?.trim() || nameFromGmapsUrl(r.googleMapsUrl) || "Unnamed place";
}

/** Normalized list (group) code; empty means "default". */
export function normalizeListCode(code: string | undefined): string {
  return (code ?? "").trim().toLowerCase() || "default";
}

/** Generates the active HungryGoHappy localStorage key for a given list code */
export function storageKey(list: string | undefined): string {
  const code = normalizeListCode(list);
  return code === "default" ? STORAGE_KEY : `${STORAGE_KEY}:${code}`;
}

/** Generates the legacy Hungry Roulette localStorage key for migration lookups */
export function legacyStorageKey(list: string | undefined): string {
  const code = normalizeListCode(list);
  return code === "default" ? LEGACY_STORAGE_KEY : `${LEGACY_STORAGE_KEY}:${code}`;
}

/**
 * Loads restaurants from browser localStorage with transparent backward-compatible migration.
 * If data does not exist under the new `hungrygohappy-restaurants` key, it falls back to
 * `hungry-roulette-restaurants`, copies the data over to the new key, and returns the result.
 */
export function loadRestaurants(list?: string): Restaurant[] {
  try {
    const key = storageKey(list);
    let raw = window.localStorage.getItem(key);

    // Backward-compatible migration: fallback to legacy key if not yet migrated
    if (!raw) {
      const legKey = legacyStorageKey(list);
      const legacyRaw = window.localStorage.getItem(legKey);
      if (legacyRaw) {
        raw = legacyRaw;
        try {
          window.localStorage.setItem(key, legacyRaw);
        } catch {
          // Ignore storage write errors in restricted or quota-exceeded environments
        }
      }
    }

    if (!raw) return DEFAULT_RESTAURANTS;
    const parsed = JSON.parse(raw) as Array<Partial<Restaurant> & { name?: string }>;
    if (!Array.isArray(parsed)) return DEFAULT_RESTAURANTS;
    // Migrate legacy entries (name-only, no URL) and dedupe by URL.
    const seen = new Set<string>();
    const out: Restaurant[] = [];
    for (const r of parsed) {
      if (!r || typeof r !== "object") continue;
      const url = typeof r.googleMapsUrl === "string" ? r.googleMapsUrl.trim() : "";
      const id = url || (typeof r.id === "string" ? r.id : "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
        googleMapsUrl: url,
        name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : undefined,
        visits: typeof r.visits === "number" ? r.visits : undefined,
        lastVisitedAt: typeof r.lastVisitedAt === "string" ? r.lastVisitedAt : undefined,
        visitDates: Array.isArray(r.visitDates)
          ? r.visitDates.filter((date): date is string => typeof date === "string" && Number.isFinite(Date.parse(date)))
          : undefined,
      });
    }
    return out.length > 0 ? out : DEFAULT_RESTAURANTS;
  } catch {
    return DEFAULT_RESTAURANTS;
  }
}

export function saveRestaurants(restaurants: Restaurant[], list?: string) {
  window.localStorage.setItem(storageKey(list), JSON.stringify(restaurants));
}

/** Legacy entries retain their one known visit, without inventing older dates. */
export function knownVisitDates(r: Restaurant): string[] {
  return r.visitDates ?? (r.lastVisitedAt ? [r.lastVisitedAt] : []);
}

export function recentVisitCount(r: Restaurant, now = new Date()): number {
  const cutoff = new Date(now);
  const day = cutoff.getDate();
  cutoff.setDate(1);
  cutoff.setMonth(cutoff.getMonth() - 3);
  const lastDay = new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate();
  cutoff.setDate(Math.min(day, lastDay));
  return knownVisitDates(r).filter((date) => {
    const time = Date.parse(date);
    return time >= cutoff.getTime() && time <= now.getTime();
  }).length;
}

/**
 * Parse a CSV of restaurants. First column is the Google Maps URL
 * (required), second column is an optional name. Accepts an optional header
 * row (google_maps_url,name) and quoted values.
 */
export function parseRestaurantsCsv(text: string): {
  restaurants: Restaurant[];
  skipped: number;
} {
  const rows = parseCsvRows(text);
  if (rows.length === 0) return { restaurants: [], skipped: 0 };

  let start = 0;
  const first = (rows[0] ?? []).map((c) => c.trim().toLowerCase());
  if (
    first[0] === "google_maps_url" ||
    first[0] === "url" ||
    first[0] === "link" ||
    first.includes("name")
  )
    start = 1;

  const restaurants: Restaurant[] = [];
  let skipped = 0;

  for (let i = start; i < rows.length; i++) {
    const cols = rows[i] ?? [];
    const googleMapsUrl = (cols[0] ?? "").trim();
    const name = (cols[1] ?? "").trim();
    if (!googleMapsUrl) {
      skipped++;
      continue;
    }
    restaurants.push({
      id: googleMapsUrl,
      googleMapsUrl,
      name: name || undefined,
    });
  }

  return { restaurants, skipped };
}

/** Minimal RFC-4180-ish CSV parser: handles quotes, commas, newlines. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }

  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** True when the link looks like a Google Maps place/search/share URL. */
export function isValidGmapsUrl(link: string): boolean {
  try {
    const u = new URL(link);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "maps.app.goo.gl") return true;
    if (h === "goo.gl" && u.pathname.startsWith("/maps")) return true;
    if (/^maps\.google\.[a-z.]+$/.test(h)) return true;
    if (/^(www\.)?google\.[a-z.]+$/.test(h) && u.pathname.startsWith("/maps")) return true;
    return false;
  } catch {
    return false;
  }
}

export type PreviewStatus = "ok" | "duplicate" | "invalid";
export interface PreviewRow {
  key: string;
  url: string;
  name?: string | undefined;
  status: PreviewStatus;
  include: boolean;
  meta?: PlaceMeta | undefined;
}

/** Comparable form of a Google Maps URL: decoded, lower-cased, tracking params and trailing slash dropped. */
export function normalizeUrlKey(url: string): string {
  let u = url.trim();
  try { u = decodeURIComponent(u.replace(/\+/g, " ")); } catch { /* keep raw */ }
  return u
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[?&](entry|g_ep|skid|hl|authuser)=[^&]*/g, "")
    .replace(/\/+$/, "");
}

/** Comparable place name: Plus Code, punctuation, case and spacing ignored. */
export function normalizeNameKey(name: string | undefined | null): string {
  if (!name) return "";
  return formatPlaceName(name)
    .replace(/\[[^\]]*\]/g, "")
    .replace(/^'/, "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

export interface DedupeIndex { has(c: { url: string; name?: string | undefined; placeId?: string | undefined }): boolean; add(c: { url: string; name?: string | undefined; placeId?: string | undefined }): void }

export function makeDedupeIndex(existing: Restaurant[] = []): DedupeIndex {
  const urls = new Set<string>();
  const names = new Set<string>();
  const ids = new Set<string>();
  const index: DedupeIndex = {
    has: (c) => {
      if (c.placeId && ids.has(c.placeId)) return true;
      if (urls.has(normalizeUrlKey(c.url))) return true;
      const n = normalizeNameKey(c.name || nameFromGmapsUrl(c.url));
      return n.length > 0 && names.has(n);
    },
    add: (c) => {
      urls.add(normalizeUrlKey(c.url));
      const n = normalizeNameKey(c.name || nameFromGmapsUrl(c.url));
      if (n) names.add(n);
      if (c.placeId) ids.add(c.placeId);
    },
  };
  for (const r of existing) index.add({ url: r.googleMapsUrl || r.id, name: displayName(r), placeId: r.placeId });
  return index;
}

/** Re-check at confirmation and at each importing channel, including incoming-batch duplicates. */
export function uniqueRestaurants(candidates: Restaurant[], existing: Restaurant[]): Restaurant[] {
  const index = makeDedupeIndex(existing);
  return candidates.filter((r) => {
    const probe = { url: r.googleMapsUrl, name: r.name, placeId: r.placeId };
    if (!isValidGmapsUrl(probe.url) || index.has(probe)) return false;
    index.add(probe);
    return true;
  });
}

/** Neutralize spreadsheet formulas even with whitespace before the trigger. Idempotent. */
export function safeSpreadsheetText(value: string): string {
  return /^(?:[\t\r\n]|\s*[=+\-@])/.test(value) ? `'${value}` : value;
}

export function preparePreviewImport(rows: PreviewRow[]): Restaurant[] {
  return uniqueRestaurants(rows.filter((r) => r.include && r.status === "ok").map((r) => ({
    id: r.url,
    googleMapsUrl: r.url,
    name: safeSpreadsheetText(r.name?.trim() || nameFromGmapsUrl(r.url) || "") || undefined,
    ...r.meta,
  })), []);
}

/** Validate candidate rows against the existing list and each other (same URL, place id, or place name = duplicate). */
export function buildPreviewRows(
  candidates: Array<{ url: string; name?: string | undefined; meta?: PlaceMeta | undefined }>,
  existing: Restaurant[],
): PreviewRow[] {
  const index = makeDedupeIndex(existing);
  return candidates.map((c, i) => {
    const url = c.url.trim();
    const probe = { url, name: c.name, placeId: c.meta?.placeId };
    let status: PreviewStatus = "ok";
    if (!isValidGmapsUrl(url)) status = "invalid";
    else if (index.has(probe)) status = "duplicate";
    if (status !== "invalid") index.add(probe);
    return { key: `${i}-${url}`, url, name: c.name, status, include: status === "ok", meta: c.meta };
  });
}

/** Display-only shortening of long URLs. */
export function truncateForDisplay(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

/** Keyless embeddable Google Maps URL for a restaurant. */
export function embedUrlFor(r: Restaurant): string {
  const name = displayName(r);
  const at = r.googleMapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);

  // 1. Prefer the restaurant's name, adding city context if available
  if (name && name !== "Unnamed place") {
    const query = r.city ? `${name}, ${r.city}` : name;
    return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`;
  }

  // 2. Fall back to raw coordinates only if no name could be resolved
  const q = at ? `${at[1]},${at[2]}` : name;
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&output=embed`;
}

function csvCell(v: string): string {
  const safe = safeSpreadsheetText(v);
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Export every restaurant attribute as CSV (visit_dates separated by "|"). */
export function restaurantsToCsv(restaurants: Restaurant[]): string {
  const header = "google_maps_url,name,visits,last_visited_at,visit_dates";
  const lines = restaurants.map((r) =>
    [r.googleMapsUrl, r.name ?? "", String(r.visits ?? 0), r.lastVisitedAt ?? "", (r.visitDates ?? []).join("|")]
      .map(csvCell)
      .join(","),
  );
  return [header, ...lines].join("\n") + "\n";
}
