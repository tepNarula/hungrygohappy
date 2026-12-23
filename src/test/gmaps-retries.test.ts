/** Exercise provider throttling without sending real requests or waiting on timers. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LIST_HEADERS, RateLimitedError, fetchGmapsList, politeFetch, retryDelay } from "@/lib/gmaps-core";
import { resolveGmapsData } from "@/lib/gmaps-resolver.functions";

/** Restore global fetch and clocks so retry tests cannot influence other suites. */
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("Google Maps resilience", () => {
  it("makes four attempts for persistent HTTP 429 and then reports busy", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("busy", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = politeFetch("https://www.google.com/maps/");
    const rejection = expect(request).rejects.toBeInstanceOf(RateLimitedError);
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("uses extended exponential delays of 1000, 2000 and 4000ms before jitter", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    expect([0, 1, 2].map((attempt) => retryDelay(attempt, null))).toEqual([1000, 2000, 4000]);
    expect(retryDelay(0, "3")).toBe(3000);
    expect(retryDelay(0, "300")).toBe(10000);
  });

  it("applies Maps XHR context to list fetches and preserves Headers overrides", async () => {
    const fetchMock = vi.fn(async () => new Response('[[null,null,null,null,"Lunch",null,null,null,[[null,[null,null,null,null,"Bangkok",[null,null,13.7,100.5]],"Cafe"]]]]'));
    vi.stubGlobal("fetch", fetchMock);
    expect((await fetchGmapsList("test-list-id")).places).toHaveLength(1);
    const first = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(first[1].headers);
    for (const [key, value] of Object.entries(LIST_HEADERS)) expect(headers.get(key)).toBe(value);
    await politeFetch("https://www.google.com/maps/", { headers: new Headers({ Accept: "application/json" }) });
    const second = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(new Headers(second[1].headers).get("accept")).toBe("application/json");
  });
});

describe("resolveGmapsData refresh optimization", () => {
  it("uses listId directly on fast path without expanding shortlinks", async () => {
    // Intent: Fast path should immediately hit entitylist and avoid redirect network hops.
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("preview/entitylist/getlist")) {
        return new Response('[[null,null,null,null,"Direct Fast List",null,null,null,[[null,[null,null,null,null,"Bangkok",[null,null,13.7,100.5]],"Quick Cafe"]]]]');
      }
      throw new Error(`Unexpected request to: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await resolveGmapsData({
      listId: "fast-path-list-id",
      url: "https://maps.app.goo.gl/dummyShortlink",
    });

    expect(result.listTitle).toBe("Direct Fast List");
    expect(result.listId).toBe("fast-path-list-id");
    expect(result.places).toHaveLength(1);
    expect(result.places[0]?.name).toBe("Quick Cafe");

    // Confirms no HTTP requests were dispatched to shortlink redirect hosts.
    for (const call of fetchMock.mock.calls) {
      expect(call[0]).toContain("preview/entitylist/getlist");
      expect(call[0]).not.toContain("maps.app.goo.gl");
    }
  });

  it("short-circuits immediately on HTTP 429 without fallback redirect attempts", async () => {
    // Fake timers skip real backoff delays inside politeFetch while keeping retry behavior intact.
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response("busy", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);

    const pending = resolveGmapsData({
      listId: "rate-limited-list-id",
      url: "https://maps.app.goo.gl/dummyShortlink",
    });
    await vi.runAllTimersAsync();
    const result = await pending;

    expect(result.error).toBe("Google Maps is busy right now. Please wait a minute and try again.");
    expect(result.places).toEqual([]);

    // Confirms it never attempted shortlink expansion hops after direct query hit rate limit.
    for (const call of fetchMock.mock.calls) {
      expect(call[0]).not.toContain("maps.app.goo.gl");
    }
  });

  it("falls back to shortlink expansion when direct list query returns not found", async () => {
    // Intent: Non-429 failure (e.g. 404 or unparseable) should fall back to URL expansion.
    const fetchMock = vi.fn(async (url: string) => {
      // Direct fast path with stale list ID returns 404.
      if (url.includes("stale-list-id")) {
        return new Response("not found", { status: 404 });
      }
      // Fallback shortlink manual redirect hop.
      if (url.includes("maps.app.goo.gl")) {
        return new Response(null, {
          status: 302,
          headers: { location: "https://www.google.com/maps/placelists/list/new-recovered-id" },
        });
      }
      // Successful fetch with recovered list ID.
      if (url.includes("new-recovered-id")) {
        return new Response('[[null,null,null,null,"Recovered List",null,null,null,[[null,[null,null,null,null,"Bangkok",[null,null,13.7,100.5]],"Recovered Cafe"]]]]');
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await resolveGmapsData({
      listId: "stale-list-id",
      url: "https://maps.app.goo.gl/shortRedirect",
    });

    expect(result.listTitle).toBe("Recovered List");
    expect(result.listId).toBe("new-recovered-id");
    expect(result.places).toHaveLength(1);
    expect(result.places[0]?.name).toBe("Recovered Cafe");
  });
});
