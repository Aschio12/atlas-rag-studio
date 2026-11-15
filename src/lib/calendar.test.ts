import { describe, expect, it } from "vitest";
import { activityByDay, dayKey, monthGrid, parseEngineTime } from "./calendar";
import type { FeedItem } from "./feed";

const item = (at: string, id = at): FeedItem => ({
  id, kind: "ingest", title: "t", detail: "d", label: "Ready", tone: "success", progress: null, at, sourceId: id, action: null,
});

describe("monthGrid", () => {
  it("is six whole weeks starting on a Monday", () => {
    const grid = monthGrid(2026, 10); // November 2026 starts on a Sunday
    expect(grid).toHaveLength(42);
    expect(grid[0]!.date.getDay()).toBe(1);
    expect(grid[0]!.key).toBe("2026-10-26"); // the Monday before the 1st
    expect(grid.filter((d) => d.inMonth)).toHaveLength(30);
    expect(grid.find((d) => d.inMonth)!.key).toBe("2026-11-01");
    expect(grid.at(-1)!.key).toBe("2026-12-06");
  });

  it("starts the first of a Monday month on the first column", () => {
    const grid = monthGrid(2026, 5); // June 2026 starts on a Monday
    expect(grid[0]!.key).toBe("2026-06-01");
    expect(grid[0]!.inMonth).toBe(true);
  });

  it("handles leap days and the turn of the year", () => {
    expect(monthGrid(2028, 1).filter((d) => d.inMonth)).toHaveLength(29);
    expect(monthGrid(2026, 11).at(-1)!.key).toMatch(/^2027-01-/);
    expect(monthGrid(2027, 0)[0]!.key).toMatch(/^2026-12-/);
  });

  it("marks today exactly once, in the month where it falls", () => {
    const today = new Date(2026, 10, 15, 12);
    expect(monthGrid(2026, 10, today).filter((d) => d.isToday).map((d) => d.key)).toEqual(["2026-11-15"]);
    expect(monthGrid(2026, 3, today).some((d) => d.isToday)).toBe(false);
  });
});

describe("activityByDay", () => {
  it("groups items by the viewer's own day", () => {
    const noon = new Date(2026, 10, 15, 12).toISOString();
    const evening = new Date(2026, 10, 15, 23, 30).toISOString();
    const nextDay = new Date(2026, 10, 16, 0, 15).toISOString();
    const by = activityByDay([item(noon, "a"), item(evening, "b"), item(nextDay, "c")]);
    expect([...by.keys()].sort()).toEqual(["2026-11-15", "2026-11-16"]);
    expect(by.get("2026-11-15")!.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("reads the engine's zone-less times as UTC", () => {
    expect(parseEngineTime("2026-11-15T10:00:00").toISOString()).toBe("2026-11-15T10:00:00.000Z");
    expect(parseEngineTime("2026-11-15T10:00:00+02:00").toISOString()).toBe("2026-11-15T08:00:00.000Z");
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
