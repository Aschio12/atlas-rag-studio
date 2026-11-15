import { describe, expect, it } from "vitest";
import { formatBytes, formatDate, plural, timeAgo, truncate } from "./format";

const NOW = Date.parse("2026-11-15T12:00:00Z");

describe("timeAgo", () => {
  it("speaks in the unit that fits", () => {
    expect(timeAgo("2026-11-15T11:59:50Z", NOW)).toBe("just now");
    expect(timeAgo("2026-11-15T11:55:00Z", NOW)).toBe("5 min ago");
    expect(timeAgo("2026-11-15T09:00:00Z", NOW)).toBe("3 h ago");
    expect(timeAgo("2026-11-13T12:00:00Z", NOW)).toBe("2 d ago");
    expect(timeAgo("2026-10-01T12:00:00Z", NOW)).toBe("1 Oct 2026");
  });
  it("reads the engine's timestamps, which carry no zone, as UTC", () => {
    expect(timeAgo("2026-11-15T11:55:00", NOW)).toBe("5 min ago");
    expect(timeAgo("2026-11-15T11:55:00+00:00", NOW)).toBe("5 min ago");
  });
  it("never claims a future time, and tolerates nothing", () => {
    expect(timeAgo("2026-11-15T13:00:00Z", NOW)).toBe("just now");
    expect(timeAgo(null, NOW)).toBe("");
    expect(timeAgo("garbage", NOW)).toBe("");
  });
});

describe("formatDate", () => {
  it("is day, short month, year", () => {
    expect(formatDate("2026-03-05T23:59:00Z")).toBe("5 Mar 2026");
    expect(formatDate("2026-03-05T23:59:00")).toBe("5 Mar 2026");
    expect(formatDate(undefined)).toBe("");
    expect(formatDate("nope")).toBe("");
  });
});

describe("formatBytes", () => {
  it("scales and rounds sensibly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
    expect(formatBytes(3.5 * 1024 ** 3)).toBe("3.5 GB");
    expect(formatBytes(-1)).toBe("");
  });
});

describe("plural and truncate", () => {
  it("pluralises", () => {
    expect(plural(1, "file")).toBe("1 file");
    expect(plural(34, "file")).toBe("34 files");
    expect(plural(0, "file")).toBe("0 files");
    expect(plural(2, "entity", "entities")).toBe("2 entities");
  });
  it("shortens on a word boundary and collapses whitespace", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("  lots   of\n space ", 50)).toBe("lots of space");
    expect(truncate("one two three four", 10)).toBe("one two…");
  });
});
