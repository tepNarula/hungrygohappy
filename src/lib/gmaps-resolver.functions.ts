/**
 * Server Functions for Google Maps Place and List Resolution
 * ==========================================================
 * Provides server-side resolution of Google Maps links, place opening hours,
 * and shared place lists. Google blocks direct browser fetches via CORS and
 * throttles automated access; routing requests through server functions enables
 * custom browser headers, polite retries, and direct list ID queries.
 */

import { createServerFn } from "@tanstack/react-start";
import {
  expandShortlink,
  extractListId,
  fetchGmapsList,
  fetchPlaceHours,
  normalizePlaceId,
  RateLimitedError,
} from "@/lib/gmaps-core";
import {
  formatPlaceName,
  isValidGmapsUrl,
  nameFromGmapsUrl,
  parseAddress,
  type PlaceMeta,
} from "@/lib/restaurants";
import type { PlaceHours } from "@/lib/opening-hours";

/**
 * Look up a place's weekly opening hours on the server (Google blocks browser CORS).
 * Returns null on any failure so the UI can simply hide the status badge.
 */
export const getPlaceHours = createServerFn({ method: "POST" })
  .inputValidator((input: { url: string; placeId?: string | undefined }) => {
    const url = String(input?.url ?? "").trim();
    // Only Google Maps HTTPS links may be fetched, preventing use as an open proxy.
    if (!url || url.length > 2000 || !url.startsWith("https://") || !isValidGmapsUrl(url)) {
      throw new Error("Invalid link");
    }
    // Accept both canonical IDs and legacy signed-hex IDs, normalizing before the Google lookup.
    const placeId = normalizePlaceId(input?.placeId);
    return { url, placeId };
  })
  .handler(async ({ data }): Promise<PlaceHours | null> => {
    try {
      return await fetchPlaceHours(data.url, data.placeId);
    } catch (e) {
      console.error("place hours lookup failed", e);
      return null;
    }
  });

/** Structure of places and list metadata returned by Google Maps resolver. */
export interface ResolvedPlaces {
  listTitle?: string | undefined;
  listId?: string | undefined;
  places: Array<{ url: string; name?: string | undefined; meta?: PlaceMeta | undefined }>;
  error?: string | undefined;
}

/** Input payload accepting an optional URL, an optional list ID, or both. */
export interface ResolveGmapsInput {
  url?: string | undefined;
  listId?: string | undefined;
}

const BUSY = "Google Maps is busy right now. Please wait a minute and try again.";

/**
 * Core Google Maps resolution routine shared by the server function and unit tests.
 * Keeping this outside `createServerFn` lets Vitest exercise the resolution logic
 * directly without needing TanStack Start's runtime AsyncLocalStorage context.
 *
 * Strategy:
 *   - Tier 1 (Fast Path): If listId is provided, queries the Google entity list endpoint
 *     directly. This avoids shortlink redirect hops and reduces HTTP 429 triggers.
 *   - Tier 2 (Fallback): If direct listId lookup fails (non-429) or is not provided,
 *     checks for an embedded list ID in the URL or expands the shortlink URL.
 *   - 429 Short-Circuit: If Google rate limits the request, aborts immediately without
 *     attempting redirect hops to prevent extending cooldown bans.
 */
export async function resolveGmapsData(data: ResolveGmapsInput): Promise<ResolvedPlaces> {
  // ------------------------------------------------------------------------
  // Tier 1: Primary fast path using stored listId directly if provided.
  // Eliminates 1-4 shortlink redirect hops and reduces 429 rate-limiting triggers.
  // ------------------------------------------------------------------------
  if (data.listId) {
    try {
      const { title, places } = await fetchGmapsList(data.listId);
      return {
        listTitle: title,
        listId: data.listId,
        places: places.map((p) => ({
          url: p.url,
          name: formatPlaceName(p.name),
          meta: { placeId: p.placeId, ...parseAddress(p.address) },
        })),
      };
    } catch (e) {
      // Short-circuit immediately on rate-limiting; retrying via redirects compounds the penalty.
      if (e instanceof RateLimitedError) return { places: [], error: BUSY };

      console.warn(`Direct list query for ${data.listId} failed, checking fallback:`, e);

      // If no fallback URL was supplied, fail fast with not-found message.
      if (!data.url) {
        return { places: [], error: "This list is private or could not be found. Check that link sharing is enabled." };
      }
      // Otherwise, fall through to Tier 2 shortlink resolution below.
    }
  }

  // Defensive check: if no URL was provided and fast path failed, return early.
  if (!data.url) {
    return { places: [], error: "A valid link is required to resolve places." };
  }

  // ------------------------------------------------------------------------
  // Tier 2: URL resolution (newly added lists or fallback for stale list IDs).
  // First checks if URL already has an unshortened list ID to avoid unnecessary hops.
  // ------------------------------------------------------------------------
  const immediateListId = extractListId(data.url);
  if (immediateListId && immediateListId !== data.listId) {
    try {
      const { title, places } = await fetchGmapsList(immediateListId);
      return {
        listTitle: title,
        listId: immediateListId,
        places: places.map((p) => ({
          url: p.url,
          name: formatPlaceName(p.name),
          meta: { placeId: p.placeId, ...parseAddress(p.address) },
        })),
      };
    } catch (e) {
      if (e instanceof RateLimitedError) return { places: [], error: BUSY };
      // Fall through to full redirect expansion if immediate extraction failed
    }
  }

  let finalUrl = data.url;
  try {
    finalUrl = await expandShortlink(data.url);
  } catch (e) {
    if (e instanceof RateLimitedError) return { places: [], error: BUSY };
    console.error("gmaps resolve failed", e);
    return { places: [], error: "Couldn't resolve that Google Maps link. Please try again." };
  }

  const listId = extractListId(finalUrl);
  if (listId) {
    try {
      const { title, places } = await fetchGmapsList(listId);
      return {
        listTitle: title,
        listId,
        places: places.map((p) => ({
          url: p.url,
          name: formatPlaceName(p.name),
          meta: { placeId: p.placeId, ...parseAddress(p.address) },
        })),
      };
    } catch (e) {
      console.error("gmaps list fetch failed", e);
      if (e instanceof RateLimitedError) return { places: [], error: BUSY };
      return { places: [], error: "This list is private or could not be found. Check that link sharing is enabled." };
    }
  }

  const isPlace = /\/maps\/place\//.test(finalUrl) || /[?&]q(uery)?=/.test(finalUrl);
  const url = isPlace ? finalUrl.split("?entry=")[0] ?? finalUrl : finalUrl;
  return { places: [{ url, name: nameFromGmapsUrl(url) ?? undefined }] };
}

/**
 * Resolve any Google Maps link (place, shortlink, or shared list) into places.
 * Validates caller input before delegating to `resolveGmapsData`.
 */
export const resolveGmapsLink = createServerFn({ method: "POST" })
  .inputValidator((input: ResolveGmapsInput) => {
    const url = String(input?.url ?? "").trim();
    const listId = String(input?.listId ?? "").trim();

    // At least one identifier must be provided.
    if (!url && !listId) {
      throw new Error("At least one of URL or list ID is required");
    }

    // Validate URL syntax if supplied.
    if (url && (url.length > 2000 || !url.startsWith("https://") || !isValidGmapsUrl(url))) {
      throw new Error("Invalid Google Maps link");
    }

    return { url: url || undefined, listId: listId || undefined };
  })
  .handler(async ({ data }): Promise<ResolvedPlaces> => resolveGmapsData(data));
