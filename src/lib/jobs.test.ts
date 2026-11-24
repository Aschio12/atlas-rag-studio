import { describe, expect, it } from "vitest";
import { advance, isFinished, percent, stageOf } from "./jobs";

describe("job stages", () => {
  it("puts every state in plain words, in order", () => {
    const states = ["queued", "parsing", "chunking", "enriching", "embedding", "indexing", "done"];
    expect(states.map((s) => stageOf(s).step)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(stageOf("parsing").label).toBe("Reading the file");
    expect(stageOf("done").label).toBe("Ready");
    expect(stageOf("failed").label).toBe("Failed");
  });

  it("shows an unknown state as it came", () => {
    expect(stageOf("sorting")).toEqual({ label: "sorting", step: 0 });
  });

  it("knows when a job is over", () => {
    expect(isFinished("done")).toBe(true);
    expect(isFinished("failed")).toBe(true);
    expect(isFinished("embedding")).toBe(false);
  });
});

describe("percent", () => {
  it("is 100 only when done, and stays within bounds", () => {
    expect(percent(40, "parsing")).toBe(40);
    expect(percent(100, "indexing")).toBe(99);
    expect(percent(-5, "queued")).toBe(0);
    expect(percent(Number.NaN, "queued")).toBe(0);
    expect(percent(12, "done")).toBe(100);
    expect(percent(33.6, "chunking")).toBe(34);
  });
});

describe("advance", () => {
  const snap = (state: string, progress: number) => ({ state, progress });

  it("never moves the bar back", () => {
    expect(advance(snap("embedding", 60), snap("embedding", 40)).progress).toBe(60);
    expect(advance(snap("parsing", 10), snap("chunking", 30)).progress).toBe(30);
  });

  it("starts over after a failure, so a retry shows from the beginning", () => {
    expect(advance(snap("failed", 50), snap("queued", 0))).toEqual(snap("queued", 0));
  });

  it("takes a failure at once, and the first snapshot as it is", () => {
    expect(advance(snap("embedding", 60), { state: "failed", progress: 60, error: "boom" })).toMatchObject({ state: "failed", error: "boom" });
    expect(advance(null, snap("queued", 0))).toEqual(snap("queued", 0));
  });
});
