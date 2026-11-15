import { describe, expect, it } from "vitest";
import { searchTemplates, STRATEGY_LABEL, TEMPLATES } from "./templates";

describe("templates", () => {
  it("have unique ids and a label for every strategy they use", () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect(STRATEGY_LABEL[t.strategy], t.id).toBeTruthy();
  });

  it("only use chunking values the engine accepts", () => {
    // The engine's ChunkingConfig: target 32-4000, overlap at most half of target, max >= target,
    // parent at least twice the child.
    for (const t of TEMPLATES) {
      const c = t.chunking;
      expect(c.target_tokens, t.id).toBeGreaterThanOrEqual(32);
      expect(c.target_tokens, t.id).toBeLessThanOrEqual(4000);
      expect(c.overlap_tokens! * 2, t.id).toBeLessThanOrEqual(c.target_tokens!);
      expect(c.max_tokens, t.id).toBeGreaterThanOrEqual(c.target_tokens!);
      expect(c.max_tokens, t.id).toBeLessThanOrEqual(8000);
      if (t.strategy === "parent_child") {
        expect(c.child_tokens! * 2, t.id).toBeLessThanOrEqual(c.parent_tokens!);
        expect(c.parent_tokens, t.id).toBeLessThanOrEqual(8000);
      }
    }
  });
});

describe("searchTemplates", () => {
  it("returns everything for an empty query", () => {
    expect(searchTemplates("")).toHaveLength(TEMPLATES.length);
    expect(searchTemplates("   ")).toHaveLength(TEMPLATES.length);
  });
  it("matches names, descriptions and tags, ignoring case", () => {
    expect(searchTemplates("CONTRACTS").map((t) => t.id)).toEqual(["contracts"]);
    expect(searchTemplates("faq").map((t) => t.id)).toEqual(["support"]);
    expect(searchTemplates("sql").map((t) => t.id)).toEqual(["tables"]);
  });
  it("needs every word to match", () => {
    expect(searchTemplates("legal graph").map((t) => t.id)).toEqual(["contracts"]);
    expect(searchTemplates("legal xyzzy")).toEqual([]);
  });
  it("finds nothing for nonsense", () => {
    expect(searchTemplates("zzzz")).toEqual([]);
  });
});
