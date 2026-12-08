import { describe, expect, it } from "vitest";
import { dayLabel, groupByDay } from "./days";

describe("dayLabel", () => {
  it("names today, yesterday, the last week's weekdays, then dates", () => {
    expect(dayLabel("2026-12-08", "2026-12-08")).toBe("Today");
    expect(dayLabel("2026-12-07", "2026-12-08")).toBe("Yesterday");
    expect(dayLabel("2026-12-03", "2026-12-08")).toBe("Thursday");
    expect(dayLabel("2026-12-01", "2026-12-08")).toBe("Dec 1");
    expect(dayLabel("2025-12-30", "2026-01-02")).toBe("Tuesday");
    expect(dayLabel("2025-11-30", "2026-01-02")).toBe("Nov 30, 2025");
  });
});

describe("groupByDay", () => {
  it("groups newest-first posts by calendar day in the viewer's time zone", () => {
    const at = (iso: string) => ({ createdAt: new Date(iso) });
    const now = new Date("2026-12-08T20:00:00Z"); // Dec 8, 12:00 in Los Angeles
    const posts = [
      at("2026-12-08T17:00:00Z"), // Dec 8, 09:00
      at("2026-12-08T05:00:00Z"), // Dec 7, 21:00 in Los Angeles, Dec 8 in UTC
      at("2026-12-07T09:00:00Z"), // Dec 7, 01:00
      at("2026-11-20T09:00:00Z"),
    ];
    const days = groupByDay(posts, now, "America/Los_Angeles");
    expect(days.map((d) => [d.label, d.items.length])).toEqual([
      ["Today", 1],
      ["Yesterday", 2],
      ["Nov 20", 1],
    ]);
    expect(groupByDay(posts, now, "UTC").map((d) => [d.label, d.items.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
      ["Nov 20", 1],
    ]);
  });
});
