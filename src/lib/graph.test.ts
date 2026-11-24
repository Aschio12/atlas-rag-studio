import { describe, expect, it } from "vitest";
import { addDetail, addEntities, emptyGraph, hueOf, linksOf, MAX_NODES, radiusOf, typesOf, visible } from "./graph";
import { layoutGraph } from "./graph-layout";

const ent = (id: string, name: string, type = "person", mention_count = 3) => ({ id, name, type, mention_count, description: `${name} desc`, aliases: [] });
const rel = (id: string, source_id: string, target_id: string, source: string, target: string, weight = 1) => ({ id, source_id, target_id, source, target, predicate: "works_with", weight, description: "" });

describe("building the graph", () => {
  it("adds entities once, keeping what was already known", () => {
    let g = addEntities(emptyGraph, [ent("a", "Ada"), ent("b", "Bob", "company")]);
    expect(Object.keys(g.nodes)).toEqual(["a", "b"]);
    g = addEntities(g, [{ id: "a", name: "Ada", type: null, mention_count: 1 }]); // a thinner copy must not erase it
    expect(g.nodes.a).toMatchObject({ type: "person", mentions: 3, description: "Ada desc" });
  });

  it("adds an entity's relations with the entities at their other end", () => {
    const g = addDetail(addEntities(emptyGraph, [ent("a", "Ada")]), { ...ent("a", "Ada"), relations: [rel("r1", "a", "b", "Ada", "Bob"), rel("r2", "c", "a", "Cy", "Ada", 5)] });
    expect(Object.keys(g.nodes).sort()).toEqual(["a", "b", "c"]);
    expect(g.nodes.a!.expanded).toBe(true);
    expect(g.nodes.b).toMatchObject({ name: "Bob", expanded: false, type: "other" });
    expect(Object.values(g.links).map((l) => [l.source, l.target])).toEqual(expect.arrayContaining([["a", "b"], ["c", "a"]]));
    expect(linksOf(g, "a")).toHaveLength(2);
    expect(linksOf(g, "b")).toHaveLength(1);
  });

  it("fills in a placeholder when the real entity arrives later", () => {
    let g = addDetail(emptyGraph, { ...ent("a", "Ada"), relations: [rel("r1", "a", "b", "Ada", "Bob")] });
    g = addEntities(g, [ent("b", "Bob", "company", 9)]);
    expect(g.nodes.b).toMatchObject({ type: "company", mentions: 9 });
  });

  it("keeps only the heaviest relations of a very connected entity", () => {
    const relations = Array.from({ length: 100 }, (_, i) => rel(`r${i}`, "hub", `n${i}`, "Hub", `N${i}`, i));
    const g = addDetail(emptyGraph, { ...ent("hub", "Hub"), relations });
    expect(Object.keys(g.links)).toHaveLength(40);
    expect(g.links.r99).toBeDefined();
    expect(g.links.r0).toBeUndefined();
  });

  it("never grows past the cap, and never links to a node it could not add", () => {
    const many = Array.from({ length: MAX_NODES + 20 }, (_, i) => ent(`e${i}`, `E${i}`));
    let g = addEntities(emptyGraph, many);
    expect(Object.keys(g.nodes)).toHaveLength(MAX_NODES);
    g = addDetail(g, { ...ent("e0", "E0"), relations: [rel("r", "e0", "extra", "E0", "Extra")] });
    expect(g.nodes.extra).toBeUndefined();
    expect(g.links.r).toBeUndefined();
  });
});

describe("what to draw", () => {
  const g = addDetail(addEntities(emptyGraph, [ent("a", "Ada"), ent("b", "Bob", "company")]), { ...ent("a", "Ada"), relations: [rel("r1", "a", "b", "Ada", "Bob")] });

  it("lists the entity types with their counts, most common first", () => {
    expect(typesOf(addEntities(g, [ent("c", "Cy")]))).toEqual([{ type: "person", count: 2 }, { type: "company", count: 1 }]);
  });

  it("hides types, and the links that touch them", () => {
    expect(visible(g, new Set()).links).toHaveLength(1);
    const v = visible(g, new Set(["company"]));
    expect(v.nodes.map((n) => n.id)).toEqual(["a"]);
    expect(v.links).toEqual([]);
  });

  it("sizes nodes by mentions within bounds, and colours a type the same way every time", () => {
    expect(radiusOf(0)).toBe(7);
    expect(radiusOf(25)).toBe(18);
    expect(radiusOf(100000)).toBe(22);
    expect(radiusOf(-5)).toBe(7);
    expect(hueOf("Person")).toBe(hueOf("person"));
    expect(typeof hueOf("anything")).toBe("number");
  });
});

describe("layoutGraph", () => {
  const nodes = ["a", "b", "c", "d", "e"].map((id) => ({ id, radius: 10 }));
  const links = [{ source: "a", target: "b" }, { source: "b", target: "c" }, { source: "d", target: "e" }];
  const opts = { width: 900, height: 560 };

  it("places every node inside the canvas", () => {
    const placed = layoutGraph(nodes, links, opts);
    expect(Object.keys(placed).sort()).toEqual(["a", "b", "c", "d", "e"]);
    for (const p of Object.values(placed)) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(28);
      expect(p.x).toBeLessThanOrEqual(872);
      expect(p.y).toBeGreaterThanOrEqual(28);
      expect(p.y).toBeLessThanOrEqual(532);
    }
  });

  it("keeps nodes apart, and linked ones nearer than unlinked ones", () => {
    const p = layoutGraph(nodes, links, opts);
    const dist = (x: string, y: string) => Math.hypot(p[x]!.x - p[y]!.x, p[x]!.y - p[y]!.y);
    expect(dist("a", "b")).toBeGreaterThan(20);
    expect(dist("a", "b")).toBeLessThan(dist("a", "e"));
  });

  it("gives the same picture for the same graph", () => {
    expect(layoutGraph(nodes, links, opts)).toEqual(layoutGraph(nodes, links, opts));
  });

  it("starts from where nodes were, and puts a new node beside its neighbour", () => {
    const first = layoutGraph(nodes, links, opts);
    const grown = layoutGraph([...nodes, { id: "f", radius: 10 }], [...links, { source: "f", target: "e" }], { ...opts, previous: first });
    const moved = Math.hypot(grown.a!.x - first.a!.x, grown.a!.y - first.a!.y);
    expect(moved).toBeLessThan(150);
    expect(Math.hypot(grown.f!.x - grown.e!.x, grown.f!.y - grown.e!.y)).toBeLessThan(200);
  });

  it("copes with nothing, one node, self links and links to missing nodes", () => {
    expect(layoutGraph([], [], opts)).toEqual({});
    const one = layoutGraph([{ id: "x", radius: 8 }], [{ source: "x", target: "x" }, { source: "x", target: "ghost" }], opts);
    expect(one.x).toBeDefined();
    expect(one.x!.x).toBeCloseTo(450, -1);
  });
});
