import { describe, expect, it } from "vitest";
import { applyEvent, elapsed, failTurn, newTurn, stopTurn, type Done } from "./chat-stream";

const DONE: Done = { answer: "Refunds take 14 days [S1].", citations: [{ label: "S1", document_id: "d1", title: "Billing", page: 2, heading_path: [], char_start: 0, char_end: 40, passages: [] }], sources: [], message_id: "m2", conversation_id: "c1" };

describe("applyEvent", () => {
  it("starts waiting, with nothing in it", () => {
    const turn = newTurn("How long do refunds take?", 1000);
    expect(turn).toMatchObject({ status: "waiting", text: "", steps: [], done: null, startedAt: 1000 });
  });

  it("keeps what was found, and the first word starts the stream and the clock", () => {
    let turn = newTurn("q", 1000);
    turn = applyEvent(turn, "retrieval", { hits: [{ chunk_id: "c" }], sources: [{ label: "S1" }] }, 1100);
    expect(turn.status).toBe("waiting"); // found, but nothing written yet
    expect(turn.retrieval?.sources).toHaveLength(1);
    turn = applyEvent(turn, "token", { text: "Refunds " }, 1400);
    turn = applyEvent(turn, "token", { text: "take 14 days" }, 1500);
    expect(turn).toMatchObject({ status: "streaming", text: "Refunds take 14 days", firstTokenAt: 1400 });
    expect(elapsed(turn)).toEqual({ firstToken: 400, total: null });
  });

  it("ignores empty tokens and unknown events", () => {
    const turn = newTurn("q");
    expect(applyEvent(turn, "token", { text: "" })).toBe(turn);
    expect(applyEvent(turn, "mystery", { a: 1 })).toBe(turn);
  });

  it("lists each citation once", () => {
    let turn = newTurn("q");
    const c = { label: "S1", title: "Billing" };
    turn = applyEvent(turn, "citation", c);
    turn = applyEvent(turn, "citation", c);
    turn = applyEvent(turn, "citation", { label: "S2", title: "Plans" });
    expect(turn.citations.map((x) => x.label)).toEqual(["S1", "S2"]);
  });

  it("keeps agent steps in order, one per sequence number", () => {
    let turn = newTurn("q");
    turn = applyEvent(turn, "step", { seq: 2, kind: "search", summary: "searched" });
    turn = applyEvent(turn, "step", { seq: 1, kind: "plan", summary: "planned" });
    turn = applyEvent(turn, "step", { seq: 2, kind: "search", summary: "searched again" });
    expect(turn.steps.map((s) => [s.seq, s.summary])).toEqual([[1, "planned"], [2, "searched again"]]);
  });

  it("finishes with the checked answer, which replaces what streamed", () => {
    let turn = newTurn("q", 1000);
    turn = applyEvent(turn, "token", { text: "draft" }, 1200);
    turn = applyEvent(turn, "done", DONE as unknown as Record<string, unknown>, 2000);
    expect(turn).toMatchObject({ status: "done", text: "Refunds take 14 days [S1].", finishedAt: 2000 });
    expect(turn.citations).toEqual(DONE.citations);
    expect(elapsed(turn)).toEqual({ firstToken: 200, total: 1000 });
  });

  it("falls back on the sources in done when no retrieval event came", () => {
    const turn = applyEvent(newTurn("q"), "done", { answer: "a", sources: [{ label: "S1" }] });
    expect(turn.retrieval?.sources).toHaveLength(1);
  });

  it("an error ends it with the message, and nothing after changes it", () => {
    let turn = applyEvent(newTurn("q"), "error", { code: "provider_unavailable", message: "The model is not reachable" });
    expect(turn).toMatchObject({ status: "error", error: { message: "The model is not reachable", code: "provider_unavailable" } });
    expect(applyEvent(turn, "token", { text: "late" })).toBe(turn);
    turn = applyEvent(newTurn("q"), "error", {});
    expect(turn.error?.message).toBe("The answer failed");
  });
});

describe("stopping and failing", () => {
  it("stop keeps the words so far", () => {
    const turn = stopTurn(applyEvent(newTurn("q", 0), "token", { text: "half an ans" }, 10), 50);
    expect(turn).toMatchObject({ status: "stopped", text: "half an ans", finishedAt: 50 });
  });

  it("stop and fail do nothing to a finished answer", () => {
    const done = applyEvent(newTurn("q"), "done", DONE as unknown as Record<string, unknown>);
    expect(stopTurn(done)).toBe(done);
    expect(failTurn(done, "x")).toBe(done);
  });

  it("a dropped connection fails the turn with a message", () => {
    expect(failTurn(newTurn("q"), "Network error", "network")).toMatchObject({ status: "error", error: { message: "Network error", code: "network" } });
  });
});
