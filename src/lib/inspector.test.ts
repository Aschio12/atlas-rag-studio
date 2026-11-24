import { describe, expect, it } from "vitest";
import type { RetrievalTrace } from "./chat-stream";
import { compareRanked, funnelOf, optionsWith, sameToggles, scopeOf, stageOf, togglesOf, tracesOf } from "./inspector";

const TRACE: RetrievalTrace = {
  query: "How long do refunds take?",
  options: { mode: "hybrid", top_k: 5, rerank: { enabled: true, candidates: 50 }, fusion: { method: "rrf", k: 60 }, transforms: { rewrite: true }, graph: { enabled: false } },
  total_ms: 180,
  chunks: { a: { title: "billing", page: 2, preview: "Refunds are issued within 14 days" }, b: { title: "plans", page: null, preview: "Pro plan" }, c: { title: "faq", page: 1, preview: "Shipping" } },
  stages: [
    { name: "scope", took_ms: 1, details: { collections: [{ id: "col1", name: "Handbook", model: "m" }] } },
    { name: "dense_search", took_ms: 30, details: { points_found: 12 } },
    { name: "sparse_search", took_ms: 12, details: { points_found: 9 } },
    {
      name: "resolve", took_ms: 5,
      details: { channels: { dense: { kept: 10, top: [{ chunk_id: "a", rank: 1, score: 0.8 }, { chunk_id: "b", rank: 2, score: 0.4 }] }, sparse: { kept: 9, top: [{ chunk_id: "b", rank: 1, score: 6 }, { chunk_id: "c", rank: 2, score: 3 }] } } },
    },
    { name: "fusion", took_ms: 2, details: { method: "rrf", fused: 14, found_by_several_channels: 5, top: [{ chunk_id: "b", rank: 1, score: 0.032, ranks: { dense: 2, sparse: 1 } }, { chunk_id: "a", rank: 2, score: 0.016, ranks: { dense: 1 } }] } },
    { name: "rerank", took_ms: 90, details: { candidates: 14, movements: [{ chunk_id: "b", from: 1, to: 2, score: 0.4 }, { chunk_id: "a", from: 2, to: 1, score: 0.9 }] } },
    { name: "result", took_ms: 0, details: { returned: 2, hits: [{ chunk_id: "a", rank: 1, score: 0.9 }, { chunk_id: "b", rank: 2, score: 0.4 }] } },
  ],
};

describe("funnelOf", () => {
  const funnel = funnelOf(TRACE);

  it("goes from each search to fusion, reranking and what was kept", () => {
    expect(funnel.map((s) => s.key)).toEqual(["dense", "sparse", "fused", "reranked", "result"]);
    expect(funnel.map((s) => s.count)).toEqual([10, 9, 14, 14, 2]);
  });

  it("explains a gap between what a search found and what survived the checks", () => {
    expect(funnel[0]!.note).toBe("12 found, 10 kept after checks");
  });

  it("draws bars against each stage's own best score", () => {
    expect(funnel[0]!.items.map((i) => i.width)).toEqual([1, 0.5]);
    expect(funnel[1]!.items.map((i) => i.width)).toEqual([1, 0.5]); // 6 and 3, a different scale
    expect(funnel[2]!.items[1]!.width).toBeCloseTo(0.5);
  });

  it("shows which searches found each fused passage", () => {
    expect(funnel[2]!.items[0]).toMatchObject({ chunkId: "b", title: "plans", note: "found by dense #2, sparse #1" });
    expect(funnel[2]!.note).toBe("5 found by more than one search");
  });

  it("shows how the reranker moved passages, in the new order", () => {
    expect(funnel[3]!.items.map((i) => [i.chunkId, i.rank, i.note])).toEqual([["a", 1, "up from #2"], ["b", 2, "down from #1"]]);
  });

  it("carries the document, page and preview of each passage", () => {
    expect(funnel[0]!.items[0]).toMatchObject({ title: "billing", page: 2, preview: "Refunds are issued within 14 days" });
  });

  it("says when the reranker failed instead of hiding the stage", () => {
    const failed = funnelOf({ ...TRACE, stages: [{ name: "rerank", took_ms: 3, details: { failed: true, error: "timeout" } }] });
    expect(failed).toEqual([{ key: "reranked", label: "Reranked", count: 0, tookMs: 3, items: [], note: "The reranker failed (timeout), so the fused order was kept." }]);
  });

  it("copes with a dense-only search and with an empty trace", () => {
    const dense = funnelOf({ ...TRACE, stages: [TRACE.stages![1]!, TRACE.stages![3]!, TRACE.stages![6]!] });
    expect(dense.map((s) => s.key)).toEqual(["dense", "sparse", "result"]); // sparse shows what resolve kept
    expect(funnelOf({ query: "q" })).toEqual([]);
    expect(stageOf({ query: "q" }, "fusion")).toBeUndefined();
  });

  it("gives a passage it has no card for a plain placeholder, and zero-width bars for zero scores", () => {
    const f = funnelOf({ query: "q", chunks: {}, stages: [{ name: "result", took_ms: 0, details: { returned: 1, hits: [{ chunk_id: "zz", rank: 1, score: 0 }] } }] });
    expect(f[0]!.items[0]).toMatchObject({ title: "Unknown document", width: 0 });
  });
});

describe("tracesOf and scopeOf", () => {
  it("is one search for a plain answer and one per search for an agent", () => {
    expect(tracesOf(TRACE).map((t) => t.label)).toEqual(["Search"]);
    const agent: RetrievalTrace = { query: "", kind: "agent", chunks: { x: { title: "t" } }, retrievals: [{ ...TRACE, query: "first" }, { ...TRACE, query: "second", chunks: { y: { title: "u" } } }] };
    const traces = tracesOf(agent);
    expect(traces.map((t) => t.label)).toEqual(["Search 1: first", "Search 2: second"]);
    expect(Object.keys(traces[1]!.trace.chunks!).sort()).toEqual(["x", "y"]); // shared cards are available to every search
    expect(tracesOf(null)).toEqual([]);
  });

  it("reads the collections that were searched", () => {
    expect(scopeOf(TRACE)).toEqual([{ id: "col1", name: "Handbook" }]);
    expect(scopeOf({ query: "q" })).toEqual([]);
  });
});

describe("toggles", () => {
  it("reads the settings a trace was made with", () => {
    expect(togglesOf(TRACE.options)).toEqual({ mode: "hybrid", rerank: true, fusion: "rrf", rewrite: true, multiQuery: false, hyde: false, stepBack: false, graph: false, topK: 5 });
    expect(togglesOf(undefined)).toMatchObject({ mode: "hybrid", rerank: false, topK: 10 });
    expect(togglesOf({ mode: "bogus", top_k: 9999 })).toMatchObject({ mode: "hybrid", topK: 50 });
  });

  it("lays the toggles over the original options without losing the rest", () => {
    const toggles = { ...togglesOf(TRACE.options), rerank: false, mode: "dense" as const, hyde: true };
    const options = optionsWith(TRACE.options, toggles) as Record<string, Record<string, unknown>>;
    expect(options).toMatchObject({ mode: "dense", top_k: 5, rerank: { enabled: false, candidates: 50 }, fusion: { method: "rrf", k: 60 }, transforms: { rewrite: true, hyde: true } });
  });

  it("knows whether anything changed", () => {
    const base = togglesOf(TRACE.options);
    expect(sameToggles(base, { ...base })).toBe(true);
    expect(sameToggles(base, { ...base, graph: true })).toBe(false);
  });
});

describe("compareRanked", () => {
  it("says who moved up or down, who is new and who dropped out", () => {
    const rows = compareRanked(
      [{ chunkId: "a", rank: 1 }, { chunkId: "b", rank: 2 }, { chunkId: "c", rank: 3 }],
      [{ chunkId: "b", rank: 1 }, { chunkId: "a", rank: 2 }, { chunkId: "d", rank: 3 }, { chunkId: "c", rank: 3 }].slice(0, 3),
    );
    expect(rows.map((r) => [r.chunkId, r.change])).toEqual([["b", "up"], ["a", "down"], ["d", "new"], ["c", "dropped"]]);
  });

  it("marks passages that stayed where they were", () => {
    expect(compareRanked([{ chunkId: "a", rank: 1 }], [{ chunkId: "a", rank: 1 }])).toEqual([{ chunkId: "a", before: 1, after: 1, change: "same" }]);
    expect(compareRanked([], [])).toEqual([]);
  });
});
