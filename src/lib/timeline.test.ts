import { describe, expect, it } from "vitest";
import { detailsOf, stepLabel, timelineOf, type RawStep } from "./timeline";

const STEPS: RawStep[] = [
  { seq: 2, kind: "search", summary: "Searched", tool: "search_collection", input: { question: "refund window" }, latency_ms: 300, result_size: 4, tokens: { prompt: 150, completion: 30 }, data: {} },
  { seq: 1, kind: "plan", summary: "Planned 1 step", latency_ms: 120, tokens: { prompt: 100, completion: 20 }, data: { route: "multi_hop", steps: [{ question: "refund window" }] } },
  { seq: 3, kind: "answer", summary: "Wrote the answer", latency_ms: 900, tokens: { prompt: 400, completion: 90 } },
];

describe("timelineOf", () => {
  it("orders the steps and turns running totals into what each step cost", () => {
    const t = timelineOf(STEPS);
    expect(t.steps.map((s) => [s.seq, s.label])).toEqual([[1, "Plan"], [2, "Search"], [3, "Answer"]]);
    expect(t.steps.map((s) => [s.promptTokens, s.completionTokens])).toEqual([[100, 20], [50, 10], [250, 60]]);
  });

  it("totals time, tokens and tool calls", () => {
    expect(timelineOf(STEPS)).toMatchObject({ totalMs: 1320, promptTokens: 400, completionTokens: 90, toolCalls: 1 });
  });

  it("never shows a negative cost when a total goes down, and copes with steps that have no tokens", () => {
    const t = timelineOf([
      { seq: 1, kind: "plan", summary: "a", tokens: { prompt: 100, completion: 10 } },
      { seq: 2, kind: "skip", summary: "b" },
      { seq: 3, kind: "grade", summary: "c", tokens: { prompt: 80, completion: 30 } },
    ]);
    expect(t.steps.map((s) => s.promptTokens)).toEqual([100, 0, 0]);
    expect(t.steps.map((s) => s.completionTokens)).toEqual([10, 0, 20]);
  });

  it("is empty for no steps", () => {
    expect(timelineOf([])).toEqual({ steps: [], totalMs: 0, promptTokens: 0, completionTokens: 0, toolCalls: 0 });
  });
});

describe("details and labels", () => {
  it("lists what went in and what came out, with readable keys", () => {
    expect(detailsOf(STEPS[0]!)).toEqual([{ key: "question", value: "refund window" }, { key: "result size", value: "4" }]);
    expect(detailsOf(STEPS[1]!)).toEqual([{ key: "route", value: "multi_hop" }, { key: "steps", value: '[{"question":"refund window"}]' }]);
  });

  it("cuts a very long value short", () => {
    const [d] = detailsOf({ seq: 1, kind: "search", summary: "x", input: { query: "a".repeat(1000) } });
    expect(d!.value.length).toBeLessThanOrEqual(280);
    expect(d!.value.endsWith("…")).toBe(true);
  });

  it("names every kind, including ones it has never seen", () => {
    expect(stepLabel("verify")).toBe("Verify");
    expect(stepLabel("new_kind")).toBe("New kind");
  });
});
