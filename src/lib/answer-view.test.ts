import { describe, expect, it } from "vitest";
import { confidenceChip, costChip, faithfulnessChip, fromMessage, fromTurn, latencyChip, qualityChips, targetOf } from "./answer-view";
import { applyEvent, newTurn } from "./chat-stream";
import { formatDuration, formatMoney, formatPercent } from "./format";

describe("formatting", () => {
  it("percent, duration and money", () => {
    expect(formatPercent(0.824)).toBe("82%");
    expect(formatPercent(1.4)).toBe("100%");
    expect(formatPercent(-1)).toBe("0%");
    expect(formatDuration(420)).toBe("420 ms");
    expect(formatDuration(1800)).toBe("1.8 s");
    expect(formatDuration(2000)).toBe("2 s");
    expect(formatDuration(42_000)).toBe("42 s");
    expect(formatDuration(125_000)).toBe("2 min 5 s");
    expect(formatDuration(120_000)).toBe("2 min");
    expect(formatDuration(Number.NaN)).toBe("—");
    expect(formatMoney(0)).toBe("$0");
    expect(formatMoney(1.5)).toBe("$1.50");
    expect(formatMoney(0.0234)).toBe("$0.023");
    expect(formatMoney(0.0012)).toBe("$0.0012");
    expect(formatMoney(0.5, "EUR")).toBe("EUR 0.500");
    expect(formatMoney(0.0000003)).toBe("under $0.0001");
    expect(formatMoney(0.0005)).toBe("$0.0005");
  });
});

describe("confidence chip", () => {
  it("names the level with the score and carries the reasons", () => {
    expect(confidenceChip({ score: 0.82, level: "high", reasons: ["Three passages agree."] })).toMatchObject({ value: "High · 82%", tone: "success", hint: "Three passages agree." });
    expect(confidenceChip({ score: 0.5, level: "medium" })).toMatchObject({ tone: "warning" });
    expect(confidenceChip({ score: 0.1, level: "none" })).toMatchObject({ value: "Very low · 10%", tone: "danger" });
    expect(confidenceChip(null)).toBeNull();
  });
});

describe("faithfulness chip", () => {
  it("is green when every claim is cited and supported", () => {
    expect(faithfulnessChip({ coverage: 1, supported_share: 1, score: 1, uncited: [], invalid: [], weak: [], claims: [] })).toMatchObject({ value: "All claims cited", tone: "success" });
  });

  it("warns about sentences without a citation, with the count in the hint", () => {
    const chip = faithfulnessChip({ coverage: 0.66, supported_share: 1, score: 0.66, uncited: ["One."], invalid: [], weak: [] })!;
    expect(chip).toMatchObject({ value: "66% grounded", tone: "warning" });
    expect(chip.hint).toBe("1 sentence has no citation");
  });

  it("is red for a citation that named no source, or a low score", () => {
    expect(faithfulnessChip({ coverage: 1, supported_share: 1, score: 1, uncited: [], invalid: ["S9"], weak: [] })).toMatchObject({ tone: "danger" });
    expect(faithfulnessChip({ coverage: 0.3, supported_share: 1, score: 0.3, uncited: [], invalid: [], weak: [] })).toMatchObject({ tone: "danger" });
  });

  it("says plainly when nothing was checked, and shows nothing for an abstention", () => {
    expect(faithfulnessChip(null)).toMatchObject({ value: "Not checked", tone: "neutral" });
    expect(faithfulnessChip({ score: null, uncited: [], invalid: [], weak: [] })).toMatchObject({ value: "No claims to check" });
    expect(faithfulnessChip(null, { abstained: true })).toBeNull();
  });
});

describe("latency and cost chips", () => {
  it("prefers the server's numbers and breaks them down", () => {
    const chip = latencyChip({ latency_ms: { total: 1800, retrieval: 300, first_token: 700, generation: 1400 } }, 2100)!;
    expect(chip).toMatchObject({ value: "1.8 s" });
    expect(chip.hint).toBe("search 300 ms · first word 700 ms · writing 1.4 s");
  });

  it("falls back on the browser's clock, and on nothing", () => {
    expect(latencyChip(null, 2500)).toMatchObject({ value: "2.5 s" });
    expect(latencyChip(null, null)).toBeNull();
  });

  it("shows the cost with the tokens, or says it is unknown", () => {
    expect(costChip({ prompt_tokens: 1200, completion_tokens: 80, cached_tokens: 400, cost: { known: true, total: 0.0012, currency: "USD", model: "gpt-x" } })).toMatchObject({
      value: "$0.0012",
      hint: "1,200 in · 80 out · 400 cached · gpt-x",
    });
    expect(costChip({ prompt_tokens: 10, completion_tokens: 5, cost: { known: false } })).toMatchObject({ value: "Unknown" });
    expect(costChip(null)).toBeNull();
  });

  it("counts an agent's whole run, not just its last call", () => {
    expect(costChip({ prompt_tokens: 100, completion_tokens: 10, agent_prompt_tokens: 900, agent_completion_tokens: 60, cost: { known: true, total: 1 } })!.hint).toContain("900 in · 60 out");
  });
});

describe("qualityChips", () => {
  it("lists the four in order, and none for a refusal", () => {
    const view = { confidence: { score: 0.9, level: "high" }, grounding: null, usage: { latency_ms: { total: 900 }, cost: { known: true, total: 0.01 } }, abstained: false, refused: false, clientMs: { firstToken: null, total: null } };
    expect(qualityChips(view).map((c) => c.key)).toEqual(["confidence", "faithfulness", "latency", "cost"]);
    expect(qualityChips({ ...view, refused: true })).toEqual([]);
    expect(qualityChips({ ...view, abstained: true }).map((c) => c.key)).not.toContain("faithfulness");
  });
});

describe("the two ways to get an answer", () => {
  it("builds the view of a live turn from its events", () => {
    let turn = newTurn("q", 100);
    turn = applyEvent(turn, "retrieval", { hits: [], sources: [{ label: "S1", title: "A" }], confidence: { score: 0.6, level: "medium" } }, 150);
    turn = applyEvent(turn, "token", { text: "Hello [S1]" }, 300);
    let view = fromTurn(turn);
    expect(view).toMatchObject({ state: "streaming", text: "Hello [S1]", id: null, clientMs: { firstToken: 200, total: null } });
    expect(view.sources).toHaveLength(1);
    expect(view.confidence?.level).toBe("medium");
    turn = applyEvent(turn, "done", { answer: "Hello [S1]", message_id: "m9", abstained: false, sources: [{ label: "S1", title: "A" }], run_id: "r1", model: "x" }, 900);
    view = fromTurn(turn);
    expect(view).toMatchObject({ state: "done", id: "m9", runId: "r1", model: "x", clientMs: { total: 800 } });
  });

  it("builds the view of a saved message from its metadata", () => {
    const view = fromMessage({
      id: "m1",
      role: "assistant",
      content: "Refunds take 14 days [S1].",
      created_at: "2026-11-24T10:00:00Z",
      feedback: -1,
      citations: [{ label: "S1", document_id: "d", title: "Billing", page: 1, heading_path: [], char_start: 0, char_end: 5, passages: [] }],
      usage: { prompt_tokens: 5 },
      retrieval_trace: null,
      metadata: { abstained: false, confidence: { score: 0.8, level: "high" }, grounding: { score: 1, uncited: [], invalid: [], weak: [] }, related: ["What about shipping?", 3], sources: [{ label: "S1", title: "Billing" }], run_id: "r2", warnings: ["w"] },
    });
    expect(view).toMatchObject({ id: "m1", state: "done", feedback: -1, runId: "r2", related: ["What about shipping?"], warnings: ["w"] });
    expect(view.citations).toHaveLength(1);
    expect(view.sources[0]?.label).toBe("S1");
  });

  it("copes with a message that has no metadata at all", () => {
    const view = fromMessage({ id: "m", role: "assistant", content: "x", created_at: "", feedback: null, citations: [], usage: null, retrieval_trace: null, metadata: null });
    expect(view).toMatchObject({ sources: [], confidence: null, grounding: null, related: [], abstained: false, feedback: null, runId: null });
  });
});

describe("targetOf", () => {
  const citation = { label: "S1", document_id: "d1", collection_id: "c1", title: "Billing", page: 3, heading_path: ["Refunds"], char_start: 100, char_end: 400, passages: [{ chunk_id: "k", char_start: 120, char_end: 200 }] };
  const source = { label: "S1", title: "Billing", page: 3, heading_path: ["Refunds"], document_id: "d1", collection_id: "c1", char_start: 100, char_end: 400, chunk_ids: ["k"], passages: [], score: 0.9, tokens: 80, text: "  Refunds are issued within 14 days.  " };

  it("joins the citation's exact span with the source's text", () => {
    expect(targetOf("S1", { citations: [citation], sources: [source] })).toEqual({
      label: "S1", collectionId: "c1", documentId: "d1", title: "Billing", page: 3, headingPath: ["Refunds"],
      charStart: 100, charEnd: 400, passages: [{ char_start: 120, char_end: 200 }], snippet: "Refunds are issued within 14 days.",
    });
  });

  it("works from a saved message, where the source has no text", () => {
    const saved = targetOf("S1", { citations: [{ ...citation, collection_id: undefined }], sources: [{ ...source, text: undefined }] });
    expect(saved).toMatchObject({ collectionId: "c1", snippet: null });
  });

  it("works from the source alone, before the citation arrives", () => {
    expect(targetOf("S1", { citations: [], sources: [source] })).toMatchObject({ documentId: "d1", charStart: 100 });
  });

  it("is null for a label nobody knows, or a document that cannot be located", () => {
    expect(targetOf("S9", { citations: [citation], sources: [source] })).toBeNull();
    expect(targetOf("S1", { citations: [{ ...citation, collection_id: undefined }], sources: [] })).toBeNull();
  });
});
