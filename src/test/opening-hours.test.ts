/** Regression coverage for parsing Google schedules and describing current local status. */
import { describe, expect, it } from "vitest";
import { parsePlaceHours } from "@/lib/gmaps-core";
import { computeOpenStatus, describeStatus, type DayHours, type PlaceHours } from "@/lib/opening-hours";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Build the weekly tuple shape Google embeds in its place detail response. */
function googleWeek(slotsByDay: Record<string, unknown[]> = {}): unknown[] {
  return DAY_NAMES.map((day) => [day, 0, null, slotsByDay[day] ?? []]);
}

/** Build a small hours object for deterministic local-time status checks. */
function hours(...days: DayHours[]): PlaceHours {
  return { state: "operational", week: days };
}

describe("Google Maps opening-hours payloads", () => {
  it("parses multiple intervals and strips Google's anti-XSSI prefix", () => {
    const payload = `)]}'\n${JSON.stringify(googleWeek({
      Monday: [
        ["8:00 AM – 12:00 PM", [[8, 0], [12, 0]]],
        ["1:00 PM – 5:30 PM", [[13, 0], [17, 30]]],
      ],
    }))}`;

    expect(parsePlaceHours(payload)).toEqual({
      state: "operational",
      week: [{ day: 1, intervals: [[480, 720], [780, 1050]] }],
    });
  });

  it("recognizes 24-hour business schedules", () => {
    const payload = JSON.stringify(googleWeek({ Monday: [["Open 24 hours", null]] }));
    expect(parsePlaceHours(payload).week).toEqual([{ day: 1, intervals: [[0, 1440]] }]);
  });

  it("preserves temporary and permanent closure states", () => {
    const week = googleWeek({ Monday: [["9:00 AM – 5:00 PM", [[9, 0], [17, 0]]]] });
    expect(parsePlaceHours(JSON.stringify({ week, label: "Temporarily closed" })).state).toBe("temporarily_closed");
    expect(parsePlaceHours(JSON.stringify({ week, label: "Permanently closed" })).state).toBe("permanently_closed");
  });

  it("returns unknown hours for malformed or unlisted payloads", () => {
    expect(parsePlaceHours("not-json")).toEqual({ state: "unknown", week: [] });
    expect(parsePlaceHours(JSON.stringify({ name: "Place with no schedule" }))).toEqual({ state: "unknown", week: [] });
  });
});

describe("opening status against local time", () => {
  it("reports current opening and the scheduled closing time", () => {
    const status = computeOpenStatus(hours({ day: 3, intervals: [[9 * 60, 17 * 60]] }), new Date(2026, 0, 7, 10, 0));
    expect(status).toEqual({ kind: "open", closesAt: "5:00 PM" });
    expect(describeStatus(status)).toBe("Currently open · closes 5:00 PM");
  });

  it("reports closing soon at the 60-minute threshold", () => {
    expect(computeOpenStatus(hours({ day: 3, intervals: [[9 * 60, 17 * 60]] }), new Date(2026, 0, 7, 16, 0)))
      .toEqual({ kind: "closing_soon", closesAt: "5:00 PM", minutes: 60 });
  });

  it("reports opening soon within the next 60 minutes", () => {
    expect(computeOpenStatus(hours({ day: 3, intervals: [[17 * 60, 21 * 60]] }), new Date(2026, 0, 7, 16, 15)))
      .toEqual({ kind: "opening_soon", opensAt: "5:00 PM", minutes: 45 });
  });

  it("reports the next opening day and time while closed", () => {
    const status = computeOpenStatus(hours({ day: 4, intervals: [[9 * 60, 17 * 60]] }), new Date(2026, 0, 7, 18, 0));
    expect(status).toEqual({ kind: "closed", opensAt: "9:00 AM", opensDay: "tomorrow" });
    expect(describeStatus(status)).toBe("Currently closed · opens tomorrow 9:00 AM");
  });

  it("keeps overnight schedules open after midnight", () => {
    // 00:30 on Thursday with Wednesday 21:00-02:00 schedule has 90 minutes remaining (open)
    expect(computeOpenStatus(hours({ day: 3, intervals: [[21 * 60, 26 * 60]] }), new Date(2026, 0, 8, 0, 30)))
      .toEqual({ kind: "open", closesAt: "2:00 AM" });
  });

  it("reports closing soon after midnight when within 60 minutes of overnight closing", () => {
    // 01:00 on Thursday with Wednesday 21:00-02:00 schedule has exactly 60 minutes remaining (closing soon)
    expect(computeOpenStatus(hours({ day: 3, intervals: [[21 * 60, 26 * 60]] }), new Date(2026, 0, 8, 1, 0)))
      .toEqual({ kind: "closing_soon", closesAt: "2:00 AM", minutes: 60 });
  });

  it("reports temporary and permanent closures before checking weekly hours", () => {
    const week = [{ day: 3, intervals: [[0, 1440] as [number, number]] }];
    expect(computeOpenStatus({ state: "temporarily_closed", week }, new Date(2026, 0, 7, 10, 0)))
      .toEqual({ kind: "temporarily_closed" });
    expect(computeOpenStatus({ state: "permanently_closed", week }, new Date(2026, 0, 7, 10, 0)))
      .toEqual({ kind: "permanently_closed" });
  });

  it("marks missing weekly hours as unlisted", () => {
    expect(computeOpenStatus({ state: "unknown", week: [] }, new Date(2026, 0, 7, 10, 0))).toEqual({ kind: "unlisted" });
  });
});
