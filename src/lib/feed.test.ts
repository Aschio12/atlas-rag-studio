import { describe, expect, it } from "vitest";
import { buildFeed, needsAttention, type EvalLike, type JobLike, type RunLike } from "./feed";

const NOW = Date.parse("2026-11-15T12:00:00Z");
const job = (over: Partial<JobLike> = {}): JobLike => ({
  id: "j1", document_title: "handbook", state: "done", progress: 100, error: null,
  created_at: "2026-11-15T10:00:00", finished_at: "2026-11-15T10:01:00", ...over,
});
const run = (over: Partial<RunLike> = {}): RunLike => ({
  id: "r1", kind: "research", question: "Summarise the refund policy", status: "done", progress: 100,
  error: null, created_at: "2026-11-15T09:00:00", finished_at: "2026-11-15T09:05:00", ...over,
});
const evaluation = (over: Partial<EvalLike> = {}): EvalLike => ({
  id: "e1", suite: "kestrel", config_name: "hybrid", status: "completed", progress: 100,
  error: null, created_at: "2026-11-15T08:00:00", finished_at: "2026-11-15T08:02:00", ...over,
});

describe("buildFeed", () => {
  it("says each kind of event in words", () => {
    const [ready] = buildFeed({ jobs: [job()] });
    expect(ready).toMatchObject({ kind: "ingest", title: "handbook is ready", label: "Ready", tone: "success" });
    const [failed] = buildFeed({ jobs: [job({ state: "failed", error: "unsupported format" })] });
    expect(failed).toMatchObject({ tone: "danger", detail: "unsupported format" });
    const [working] = buildFeed({ jobs: [job({ state: "embedding", progress: 60, finished_at: null })] });
    expect(working).toMatchObject({ tone: "info", label: "Processing", progress: 60, detail: "Step: embedding" });
    expect(buildFeed({ jobs: [job({ state: "queued" })] })[0]).toMatchObject({ tone: "neutral", label: "Queued" });
  });

  it("describes runs by their kind and status", () => {
    expect(buildFeed({ runs: [run()] })[0]).toMatchObject({ title: "Research: Summarise the refund policy", tone: "success" });
    expect(buildFeed({ runs: [run({ kind: "team", status: "failed", error: "model down" })] })[0]).toMatchObject({
      title: expect.stringMatching(/^Team:/), tone: "danger", detail: "model down",
    });
    expect(buildFeed({ runs: [run({ status: "running", progress: 40 })] })[0]).toMatchObject({ tone: "info", progress: 40 });
    expect(buildFeed({ runs: [run({ status: "cancelled" })] })[0]).toMatchObject({ tone: "neutral", label: "Cancelled" });
    expect(buildFeed({ runs: [run({ kind: "agent" })] })[0]!.title).toMatch(/^Agent:/);
  });

  it("describes evaluations", () => {
    expect(buildFeed({ evals: [evaluation()] })[0]).toMatchObject({ kind: "eval", title: "Evaluation of kestrel (hybrid)", tone: "success" });
    expect(buildFeed({ evals: [evaluation({ status: "running", progress: 10 })] })[0]).toMatchObject({ tone: "info", progress: 10 });
    expect(buildFeed({ evals: [evaluation({ status: "failed" })] })[0]).toMatchObject({ tone: "danger" });
  });

  it("merges the three sources newest first and honours the limit", () => {
    const feed = buildFeed({ jobs: [job()], runs: [run()], evals: [evaluation()] });
    expect(feed.map((i) => i.kind)).toEqual(["ingest", "run", "eval"]); // 10:01, 09:05, 08:02
    expect(buildFeed({ jobs: [job(), job({ id: "j2" }), job({ id: "j3" })] }, 2)).toHaveLength(2);
    expect(buildFeed({})).toEqual([]);
  });

  it("says what can be done with an item: retry a failed job, cancel a running run", () => {
    expect(buildFeed({ jobs: [job({ state: "failed" })] })[0]).toMatchObject({ action: "retry", sourceId: "j1" });
    expect(buildFeed({ jobs: [job()] })[0]!.action).toBeNull();
    expect(buildFeed({ runs: [run({ status: "running" })] })[0]).toMatchObject({ action: "cancel", sourceId: "r1" });
    expect(buildFeed({ runs: [run({ status: "failed" })] })[0]!.action).toBeNull();
    expect(buildFeed({ evals: [evaluation({ status: "running" })] })[0]!.action).toBeNull();
  });

  it("gives every item a distinct id even when ids collide across kinds", () => {
    const ids = buildFeed({ jobs: [job({ id: "x" })], runs: [run({ id: "x" })], evals: [evaluation({ id: "x" })] }).map((i) => i.id);
    expect(new Set(ids).size).toBe(3);
  });
});

describe("needsAttention", () => {
  it("is quiet when everything finished fine", () => {
    expect(needsAttention({ jobs: [job()], runs: [run()], evals: [evaluation()] }, NOW)).toBe(false);
    expect(needsAttention({}, NOW)).toBe(false);
  });
  it("is raised by anything in flight", () => {
    expect(needsAttention({ jobs: [job({ state: "parsing" })] }, NOW)).toBe(true);
    expect(needsAttention({ jobs: [job({ state: "queued" })] }, NOW)).toBe(true);
    expect(needsAttention({ runs: [run({ status: "running" })] }, NOW)).toBe(true);
    expect(needsAttention({ evals: [evaluation({ status: "running" })] }, NOW)).toBe(true);
  });
  it("is raised by a recent failure but not an old one", () => {
    expect(needsAttention({ jobs: [job({ state: "failed", finished_at: "2026-11-15T10:00:00" })] }, NOW)).toBe(true);
    expect(needsAttention({ jobs: [job({ state: "failed", finished_at: "2026-11-10T10:00:00" })] }, NOW)).toBe(false);
    expect(needsAttention({ runs: [run({ status: "failed", finished_at: null, created_at: "2026-11-15T11:00:00" })] }, NOW)).toBe(true);
  });
});
