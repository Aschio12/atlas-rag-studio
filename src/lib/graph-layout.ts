import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";

export type Point = { x: number; y: number };
type LayoutNode = SimulationNodeDatum & { id: string; r: number };

/**
 * Where to put the nodes (Phase 8.5), by running a force simulation to rest before anything is
 * drawn: linked nodes pull together, all nodes push apart, and the picture is centred. Nodes that
 * were placed before start where they were, so exploring does not shuffle what the reader has
 * already seen; new nodes start beside a neighbour they are linked to.
 */
export function layoutGraph(
  nodes: { id: string; radius: number }[],
  links: { source: string; target: string }[],
  opts: { width: number; height: number; previous?: Record<string, Point>; ticks?: number },
): Record<string, Point> {
  if (nodes.length === 0) return {};
  const { width, height, previous = {} } = opts;
  const known = new Set(nodes.map((n) => n.id));
  const neighbour = new Map<string, string>();
  for (const l of links) {
    if (!neighbour.has(l.source)) neighbour.set(l.source, l.target);
    if (!neighbour.has(l.target)) neighbour.set(l.target, l.source);
  }

  const sim: LayoutNode[] = nodes.map((n, i) => {
    const before = previous[n.id];
    const friend = neighbour.get(n.id);
    const anchor = before ?? (friend ? previous[friend] : undefined);
    // spread newcomers on a spiral so none start on top of another
    const angle = i * 2.399963;
    const radius = 18 + 9 * Math.sqrt(i);
    return {
      id: n.id,
      r: n.radius,
      x: before ? before.x : (anchor?.x ?? width / 2) + Math.cos(angle) * radius,
      y: before ? before.y : (anchor?.y ?? height / 2) + Math.sin(angle) * radius,
    };
  });

  const edges: SimulationLinkDatum<LayoutNode>[] = links
    .filter((l) => known.has(l.source) && known.has(l.target) && l.source !== l.target)
    .map((l) => ({ source: l.source, target: l.target }));

  const simulation = forceSimulation(sim)
    .force("link", forceLink<LayoutNode, SimulationLinkDatum<LayoutNode>>(edges).id((d) => d.id).distance(86).strength(0.5))
    .force("charge", forceManyBody().strength(-260).distanceMax(420))
    .force("collide", forceCollide<LayoutNode>().radius((d) => d.r + 14))
    .force("x", forceX(width / 2).strength(0.045))
    .force("y", forceY(height / 2).strength(0.06))
    .force("center", forceCenter(width / 2, height / 2).strength(0.05))
    .alpha(Object.keys(previous).length ? 0.5 : 1) // gentler when most nodes already have a place
    .stop();
  simulation.tick(opts.ticks ?? 260);

  const margin = 28;
  const out: Record<string, Point> = {};
  for (const n of sim) {
    out[n.id] = {
      x: Math.min(Math.max(n.x ?? width / 2, margin), width - margin),
      y: Math.min(Math.max(n.y ?? height / 2, margin), height - margin),
    };
  }
  return out;
}
