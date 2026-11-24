/**
 * Cutting a document's text into the pieces a reader sees (Phase 8.2): plain text, the section a
 * citation points into, the exact passage the answer used, headings, and page markers. Offsets are
 * characters of the parsed text, the same ones the engine's citations carry.
 */
export type Range = { start: number; end: number; kind: "block" | "passage" };
export type Page = { page: number; char_start: number };
export type Heading = { char_start: number };

export type Segment = {
  text: string;
  start: number;
  kind: "plain" | "block" | "passage";
  heading: boolean;
  /** Set on the first segment of a page: the number to show on the marker above it. */
  pageBefore?: number;
};

export function buildSegments(
  text: string,
  opts: { ranges?: Range[]; pages?: Page[]; headings?: Heading[] } = {},
): Segment[] {
  const n = text.length;
  if (n === 0) return [];
  const clamp = (x: number) => Math.min(Math.max(Math.trunc(x), 0), n);
  const ranges = (opts.ranges ?? [])
    .map((r) => ({ ...r, start: clamp(r.start), end: clamp(r.end) }))
    .filter((r) => r.end > r.start);
  const pages = (opts.pages ?? []).map((p) => ({ page: p.page, at: clamp(p.char_start) }));
  const headings = (opts.headings ?? []).map((h) => {
    const start = clamp(h.char_start);
    const eol = text.indexOf("\n", start);
    return { start, end: eol === -1 ? n : eol };
  });

  const cuts = new Set<number>([0, n]);
  for (const r of ranges) {
    cuts.add(r.start);
    cuts.add(r.end);
  }
  for (const p of pages) cuts.add(p.at);
  for (const h of headings) {
    cuts.add(h.start);
    cuts.add(h.end);
  }
  const points = [...cuts].sort((a, b) => a - b);

  const segments: Segment[] = [];
  const markedPages = new Set<number>();
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (b <= a) continue;
    const covers = (r: { start: number; end: number }) => r.start <= a && b <= r.end;
    const kind = ranges.some((r) => r.kind === "passage" && covers(r))
      ? "passage"
      : ranges.some((r) => r.kind === "block" && covers(r))
        ? "block"
        : "plain";
    const page = pages.find((p) => p.at === a && !markedPages.has(p.page));
    if (page) markedPages.add(page.page);
    segments.push({
      text: text.slice(a, b),
      start: a,
      kind,
      heading: headings.some(covers),
      ...(page ? { pageBefore: page.page } : {}),
    });
  }
  return segments;
}

/** The ranges of a citation: the cited block, and inside it the passages the search matched. */
export function rangesOf(source: {
  char_start: number;
  char_end: number;
  passages?: { char_start: number; char_end: number }[];
}): Range[] {
  return [
    { start: source.char_start, end: source.char_end, kind: "block" },
    ...(source.passages ?? []).map((p) => ({ start: p.char_start, end: p.char_end, kind: "passage" as const })),
  ];
}
