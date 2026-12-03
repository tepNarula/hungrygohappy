import { beforeEach, describe, expect, it } from "vitest";
import {
  knownVisitDates,
  recentVisitCount,
  loadRestaurants,
  saveRestaurants,
  storageKey,
  legacyStorageKey,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  type Restaurant,
} from "@/lib/restaurants";

const restaurant: Restaurant = {
  id: "https://maps.google.com/maps?q=Cafe",
  googleMapsUrl: "https://maps.google.com/maps?q=Cafe",
};

describe("Restaurant visit history & storage migration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("counts only dates in the last three months, inclusive", () => {
    const now = new Date("2026-10-15T12:00:00Z");
    expect(
      recentVisitCount(
        {
          ...restaurant,
          visitDates: [
            "2026-07-15T12:00:00Z",
            "2026-10-15T12:00:00Z",
            "2026-07-15T11:59:59Z",
            "2026-10-16T12:00:00Z",
            "invalid",
          ],
        },
        now,
      ),
    ).toBe(2);
  });

  it("uses only the known last visit for legacy data", () => {
    const legacy = { ...restaurant, visits: 20, lastVisitedAt: "2026-10-01T12:00:00Z" };
    expect(knownVisitDates(legacy)).toEqual([legacy.lastVisitedAt]);
    expect(recentVisitCount(legacy, new Date("2026-10-15T12:00:00Z"))).toBe(1);
    expect(recentVisitCount({ ...restaurant, visits: 20 })).toBe(0);
  });

  it("preserves history across storage reloads using the active HungryGoHappy key", () => {
    const entry = { ...restaurant, visitDates: ["2026-10-01T12:00:00Z"] };
    saveRestaurants([entry]);

    // Check that saveRestaurants writes to the rebranded key
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();
    expect(loadRestaurants()[0]?.visitDates).toEqual(entry.visitDates);
  });

  it("clamps month-end boundaries", () => {
    const now = new Date(2026, 4, 31, 12);
    expect(
      recentVisitCount(
        {
          ...restaurant,
          visitDates: [
            new Date(2026, 1, 28, 12).toISOString(),
            new Date(2026, 1, 28, 11).toISOString(),
          ],
        },
        now,
      ),
    ).toBe(1);
  });

  it("migrates legacy default list data from hungry-roulette-restaurants on load", () => {
    const legacyEntry = {
      id: "https://maps.google.com/maps?q=LegacyCafe",
      googleMapsUrl: "https://maps.google.com/maps?q=LegacyCafe",
      name: "Legacy Cafe",
      visits: 3,
      visitDates: ["2026-11-01T10:00:00Z"],
    };

    // Simulate existing user cache under legacy Hungry Roulette key
    window.localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify([legacyEntry]));
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();

    // Loading should retrieve legacy data and populate the rebranded storage key
    const loaded = loadRestaurants("default");
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.name).toBe("Legacy Cafe");
    expect(loaded[0]?.visitDates).toEqual(["2026-11-01T10:00:00Z"]);

    // Verify key was migrated to HungryGoHappy in localStorage
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeTruthy();
  });

  it("migrates legacy custom group-code list data on load", () => {
    const listCode = "office-crew";
    const legacyEntry = {
      id: "https://maps.google.com/maps?q=OfficeBistro",
      googleMapsUrl: "https://maps.google.com/maps?q=OfficeBistro",
      name: "Office Bistro",
    };

    window.localStorage.setItem(legacyStorageKey(listCode), JSON.stringify([legacyEntry]));
    expect(window.localStorage.getItem(storageKey(listCode))).toBeNull();

    const loaded = loadRestaurants(listCode);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.name).toBe("Office Bistro");

    // Verify custom list key migrated
    expect(window.localStorage.getItem(storageKey(listCode))).toBeTruthy();
  });
});
