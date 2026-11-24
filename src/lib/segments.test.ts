import { describe, expect, it } from "vitest";
import { buildSegments, rangesOf } from "./segments";

const joined = (s: ReturnType<typeof buildSegments>) => s.map((x) => x.text).join("");

describe("buildSegments", () => {
  const TEXT = "Intro line.\nRefunds are issued within 14 days. Shipping takes two days.\nEnd.";

  it("returns plain text as one piece, and nothing for no text", () => {
    expect(buildSegments("hello")).toEqual([{ text: "hello", start: 0, kind: "plain", heading: false }]);
    expect(buildSegments("")).toEqual([]);
  });

  it("marks the cited block and the passage inside it, and always reassembles the text", () => {
    const start = TEXT.indexOf("Refunds");
    const passage = TEXT.indexOf("Refunds are issued within 14 days.");
    const segments = buildSegments(TEXT, {
      ranges: [
        { start, end: start + 58, kind: "block" },
        { start: passage, end: passage + "Refunds are issued within 14 days.".length, kind: "passage" },
      ],
    });
    expect(joined(segments)).toBe(TEXT);
    expect(segments.map((s) => s.kind)).toEqual(["plain", "passage", "block", "plain"]);
    expect(segments[1]!.text).toBe("Refunds are issued within 14 days.");
  });

  it("lets the passage win where it overlaps the block", () => {
    const segments = buildSegments("0123456789", {
      ranges: [
        { start: 2, end: 8, kind: "block" },
        { start: 4, end: 6, kind: "passage" },
      ],
    });
    expect(segments.map((s) => [s.text, s.kind])).toEqual([["01", "plain"], ["23", "block"], ["45", "passage"], ["67", "block"], ["89", "plain"]]);
  });

  it("clips ranges that run past the text and drops empty or backwards ones", () => {
    const segments = buildSegments("abcdef", {
      ranges: [
        { start: -5, end: 3, kind: "block" },
        { start: 4, end: 99, kind: "passage" },
        { start: 3, end: 3, kind: "block" },
        { start: 5, end: 2, kind: "block" },
      ],
    });
    expect(joined(segments)).toBe("abcdef");
    expect(segments.map((s) => [s.text, s.kind])).toEqual([["abc", "block"], ["d", "plain"], ["ef", "passage"]]);
  });

  it("puts a page marker on the first piece of each page, once", () => {
    const segments = buildSegments("page one text page two text", {
      pages: [{ page: 1, char_start: 0 }, { page: 2, char_start: 15 }],
      ranges: [{ start: 15, end: 20, kind: "block" }],
    });
    expect(segments.filter((s) => s.pageBefore).map((s) => [s.pageBefore, s.start])).toEqual([[1, 0], [2, 15]]);
    expect(joined(segments)).toBe("page one text page two text");
  });

  it("styles a heading's line only", () => {
    const text = "Title\nbody text\nSecond\nmore";
    const segments = buildSegments(text, { headings: [{ char_start: 0 }, { char_start: 16 }] });
    expect(segments.filter((s) => s.heading).map((s) => s.text)).toEqual(["Title", "Second"]);
    expect(joined(segments)).toBe(text);
  });

  it("copes with a heading on the last line and an offset past the end", () => {
    expect(buildSegments("a\nHead", { headings: [{ char_start: 2 }, { char_start: 500 }] }).filter((s) => s.heading).map((s) => s.text)).toEqual(["Head"]);
  });

  it("is exact for text with multi-byte characters", () => {
    const text = "naïve café — 14 jours";
    const i = text.indexOf("café");
    const segments = buildSegments(text, { ranges: [{ start: i, end: i + 4, kind: "passage" }] });
    expect(segments.find((s) => s.kind === "passage")!.text).toBe("café");
  });
});

describe("rangesOf", () => {
  it("is the block and each passage inside it", () => {
    expect(rangesOf({ char_start: 10, char_end: 90, passages: [{ char_start: 20, char_end: 40 }] })).toEqual([
      { start: 10, end: 90, kind: "block" },
      { start: 20, end: 40, kind: "passage" },
    ]);
    expect(rangesOf({ char_start: 1, char_end: 2 })).toEqual([{ start: 1, end: 2, kind: "block" }]);
  });
});
