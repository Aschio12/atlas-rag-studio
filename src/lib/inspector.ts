/**
 * The retrieval inspector's data (Phase 8.3): a retrieval trace turned into a funnel (what each
 * search found, what fusion made of it, what the reranker did, what was kept), and the helpers for
 * re-running a search with other settings and comparing the two.
 *
 * Scores from different stages are on different scales (cosine similarity, BM25, fused rank
 * scores), so a bar is drawn against the best score of its own stage, never across stages.
 */
import type { RetrievalTrace, TraceStage } from "./chat-stream";

export type FunnelItem = {
  chunkId: string;
  rank: number;
  score: number | null;
  /** 0 to 1, against the best score in this stage. */
  width: number;
  title: string;
  page: number | null;
  preview: string;
  note: string | null;
};

export type FunnelStage = {
  key: "dense" | "sparse" | "graph" | "fused" | "reranked" | "result";
  label: string;
  /** How many passages this stage found or kept in all (the list below may show fewer). */
  count: number;
  tookMs: number | null;
  items: FunnelItem[];
  note: string | null;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

export const stageOf = (trace: RetrievalTrace, name: string): TraceStage | undefined => trace.stages?.find((s) => s.name === name);

function cardOf(trace: RetrievalTrace, chunkId: string) {
  const card = trace.chunks?.[chunkId];
  return { title: card?.title ?? "Unknown document", page: card?.page ?? null, preview: card?.preview ?? "" };
}

function withBars(items: Omit<FunnelItem, "width">[]): FunnelItem[] {
  const best = Math.max(0, ...items.map((i) => i.score ?? 0));
  return items.map((i) => ({ ...i, width: best > 0 && i.score !== null ? Math.min(Math.max(i.score / best, 0), 1) : 0 }));
}

function item(trace: RetrievalTrace, raw: Obj, note: string | null = null): Omit<FunnelItem, "width"> {
  const chunkId = str(raw.chunk_id);
  return { chunkId, rank: num(raw.rank) ?? 0, score: num(raw.score), note, ...cardOf(trace, chunkId) };
}

const CHANNELS: Record<string, { key: FunnelStage["key"]; label: string; stage: string }> = {
  dense: { key: "dense", label: "Dense (meaning)", stage: "dense_search" },
  sparse: { key: "sparse", label: "Sparse (keywords)", stage: "sparse_search" },
  graph: { key: "graph", label: "Knowledge graph", stage: "" },
};

export function funnelOf(trace: RetrievalTrace): FunnelStage[] {
  const out: FunnelStage[] = [];
  const resolved = obj(obj(stageOf(trace, "resolve")?.details).channels);
  for (const [name, def] of Object.entries(CHANNELS)) {
    const channel = obj(resolved[name]);
    const searched = stageOf(trace, def.stage);
    if (!searched && Object.keys(channel).length === 0) continue;
    const top = arr(channel.top).map((r) => item(trace, r));
    const found = num(searched?.details.points_found);
    out.push({
      key: def.key,
      label: def.label,
      count: num(channel.kept) ?? found ?? top.length,
      tookMs: searched?.took_ms ?? null,
      items: withBars(top),
      note: found !== null && num(channel.kept) !== null && found !== num(channel.kept) ? `${found} found, ${channel.kept} kept after checks` : null,
    });
  }

  const fusion = stageOf(trace, "fusion");
  if (fusion) {
    const d = fusion.details;
    const items = arr(d.top).map((r) => {
      const ranks = obj(r.ranks);
      const where = Object.entries(ranks).map(([channel, rank]) => `${channel} #${rank}`).join(", ");
      return item(trace, r, where ? `found by ${where}` : null);
    });
    out.push({
      key: "fused",
      label: `Fused (${str(d.method).toUpperCase() || "fusion"})`,
      count: num(d.fused) ?? items.length,
      tookMs: fusion.took_ms,
      items: withBars(items),
      note: num(d.found_by_several_channels) ? `${d.found_by_several_channels} found by more than one search` : null,
    });
  }

  const rerank = stageOf(trace, "rerank");
  if (rerank && !rerank.details.failed) {
    const moves = arr(rerank.details.movements)
      .map((m) => {
        const from = num(m.from);
        const to = num(m.to) ?? 0;
        const delta = from === null ? null : from - to;
        const note = delta === null ? null : delta > 0 ? `up from #${from}` : delta < 0 ? `down from #${from}` : "unchanged";
        return item(trace, { chunk_id: m.chunk_id, rank: to, score: m.score }, note);
      })
      .sort((a, b) => a.rank - b.rank);
    out.push({ key: "reranked", label: "Reranked", count: num(rerank.details.candidates) ?? moves.length, tookMs: rerank.took_ms, items: withBars(moves), note: null });
  } else if (rerank?.details.failed) {
    out.push({ key: "reranked", label: "Reranked", count: 0, tookMs: rerank.took_ms, items: [], note: `The reranker failed (${str(rerank.details.error) || "unknown error"}), so the fused order was kept.` });
  }

  const result = stageOf(trace, "result");
  if (result) {
    const hits = arr(result.details.hits).map((h) => item(trace, h));
    out.push({ key: "result", label: "Kept for the answer", count: num(result.details.returned) ?? hits.length, tookMs: null, items: withBars(hits), note: null });
  }
  return out;
}

/** An agent run holds one trace per search it made; a plain answer holds one. */
export function tracesOf(trace: RetrievalTrace | null | undefined): { label: string; trace: RetrievalTrace }[] {
  if (!trace) return [];
  if (trace.kind === "agent" && trace.retrievals?.length) {
    return trace.retrievals.map((t, i) => ({ label: `Search ${i + 1}: ${t.query}`, trace: { ...t, chunks: { ...trace.chunks, ...t.chunks } } }));
  }
  return [{ label: "Search", trace }];
}

export function scopeOf(trace: RetrievalTrace): { id: string; name: string }[] {
  return arr(stageOf(trace, "scope")?.details.collections).map((c) => ({ id: str(c.id), name: str(c.name) })).filter((c) => c.id);
}

// ---- trying other settings ------------------------------------------------------------------

export type Toggles = {
  mode: "hybrid" | "dense" | "sparse";
  rerank: boolean;
  fusion: "rrf" | "weighted";
  rewrite: boolean;
  multiQuery: boolean;
  hyde: boolean;
  stepBack: boolean;
  graph: boolean;
  topK: number;
};

const bool = (v: unknown) => v === true;

/** The settings a trace was made with, as the toggles the inspector shows. */
export function togglesOf(options: Record<string, unknown> | undefined): Toggles {
  const o = obj(options);
  const t = obj(o.transforms);
  const mode = str(o.mode);
  return {
    mode: mode === "dense" || mode === "sparse" ? mode : "hybrid",
    rerank: bool(obj(o.rerank).enabled),
    fusion: str(obj(o.fusion).method) === "weighted" ? "weighted" : "rrf",
    rewrite: bool(t.rewrite),
    multiQuery: bool(t.multi_query),
    hyde: bool(t.hyde),
    stepBack: bool(t.step_back),
    graph: bool(obj(o.graph).enabled),
    topK: Math.min(Math.max(num(o.top_k) ?? 10, 1), 50),
  };
}

/** The original options with the toggles laid over them, so every other setting carries over. */
export function optionsWith(base: Record<string, unknown> | undefined, toggles: Toggles): Record<string, unknown> {
  const o = obj(base);
  return {
    ...o,
    mode: toggles.mode,
    top_k: toggles.topK,
    rerank: { ...obj(o.rerank), enabled: toggles.rerank },
    fusion: { ...obj(o.fusion), method: toggles.fusion },
    graph: { ...obj(o.graph), enabled: toggles.graph },
    transforms: { ...obj(o.transforms), rewrite: toggles.rewrite, multi_query: toggles.multiQuery, hyde: toggles.hyde, step_back: toggles.stepBack },
  };
}

export function sameToggles(a: Toggles, b: Toggles): boolean {
  return (Object.keys(a) as (keyof Toggles)[]).every((k) => a[k] === b[k]);
}

export type Movement = { chunkId: string; before: number | null; after: number | null; change: "same" | "up" | "down" | "new" | "dropped" };

/** How the ranked passages of two runs compare: who moved, who is new, who dropped out. */
export function compareRanked(before: { chunkId: string; rank: number }[], after: { chunkId: string; rank: number }[]): Movement[] {
  const b = new Map(before.map((x) => [x.chunkId, x.rank]));
  const a = new Map(after.map((x) => [x.chunkId, x.rank]));
  const rows: Movement[] = [];
  for (const [chunkId, rank] of a) {
    const was = b.get(chunkId) ?? null;
    rows.push({ chunkId, before: was, after: rank, change: was === null ? "new" : rank < was ? "up" : rank > was ? "down" : "same" });
  }
  for (const [chunkId, rank] of b) if (!a.has(chunkId)) rows.push({ chunkId, before: rank, after: null, change: "dropped" });
  return rows.sort((x, y) => (x.after ?? 1e9) - (y.after ?? 1e9) || (x.before ?? 0) - (y.before ?? 0));
}
