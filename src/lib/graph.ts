/**
 * The knowledge graph as the Studio holds it (Phase 8.5): entities as nodes, relations as links.
 * The engine only hands out a collection's best-connected entities and, for one entity at a time,
 * its relations, so the picture is built up as the reader explores; every function here returns a
 * new graph and none of them touch the network.
 */
export type GNode = {
  id: string;
  name: string;
  type: string;
  mentions: number;
  description: string;
  aliases: string[];
  /** Its relations have been loaded. */
  expanded: boolean;
};

export type GLink = { id: string; source: string; target: string; predicate: string; weight: number };

export type GraphData = { nodes: Record<string, GNode>; links: Record<string, GLink> };

export const emptyGraph: GraphData = { nodes: {}, links: {} };

export const MAX_NODES = 250;
const NEIGHBOURS_PER_EXPANSION = 40;

type EntityLike = { id: string; name: string; type?: string | null; mention_count?: number | null; description?: string | null; aliases?: string[] | null };
type RelationLike = { id: string; source: string; source_id: string; predicate: string; target: string; target_id: string; weight?: number | null };

function node(e: EntityLike, expanded = false): GNode {
  return { id: e.id, name: e.name, type: e.type || "other", mentions: e.mention_count ?? 0, description: e.description ?? "", aliases: e.aliases ?? [], expanded };
}

function put(g: GraphData, n: GNode): GraphData {
  const old = g.nodes[n.id];
  if (!old) return Object.keys(g.nodes).length >= MAX_NODES ? g : { ...g, nodes: { ...g.nodes, [n.id]: n } };
  // keep what is already known: a placeholder from a relation must not wipe a real entity
  const richer: GNode = {
    ...old,
    name: n.name || old.name,
    type: n.type !== "other" || old.type === "other" ? n.type : old.type,
    mentions: Math.max(old.mentions, n.mentions),
    description: n.description || old.description,
    aliases: n.aliases.length ? n.aliases : old.aliases,
    expanded: old.expanded || n.expanded,
  };
  return { ...g, nodes: { ...g.nodes, [n.id]: richer } };
}

export function addEntities(g: GraphData, entities: EntityLike[]): GraphData {
  return entities.reduce((acc, e) => put(acc, node(e)), g);
}

/** One entity's relations: the entity itself, the entities on the other end, and the links. */
export function addDetail(g: GraphData, detail: EntityLike & { relations: RelationLike[] }): GraphData {
  let next = put(g, node(detail, true));
  const relations = [...detail.relations].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0)).slice(0, NEIGHBOURS_PER_EXPANSION);
  for (const r of relations) {
    const ends: [string, string][] = [[r.source_id, r.source], [r.target_id, r.target]];
    for (const [id, name] of ends) if (!next.nodes[id]) next = put(next, node({ id, name }));
    if (!next.nodes[r.source_id] || !next.nodes[r.target_id]) continue; // the cap was reached
    next = { ...next, links: { ...next.links, [r.id]: { id: r.id, source: r.source_id, target: r.target_id, predicate: r.predicate, weight: r.weight ?? 1 } } };
  }
  return next;
}

export function typesOf(g: GraphData): { type: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const n of Object.values(g.nodes)) counts.set(n.type, (counts.get(n.type) ?? 0) + 1);
  return [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
}

/** What to draw: the nodes of the types that are not hidden, and the links between them. */
export function visible(g: GraphData, hidden: ReadonlySet<string>): { nodes: GNode[]; links: GLink[] } {
  const nodes = Object.values(g.nodes).filter((n) => !hidden.has(n.type));
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, links: Object.values(g.links).filter((l) => ids.has(l.source) && ids.has(l.target)) };
}

export function linksOf(g: GraphData, id: string): GLink[] {
  return Object.values(g.links).filter((l) => l.source === id || l.target === id);
}

/** Node radius in pixels: more mentions, bigger, but never dominating. */
export function radiusOf(mentions: number): number {
  return Math.round(Math.min(7 + Math.sqrt(Math.max(mentions, 0)) * 2.2, 22));
}

/** A colour per entity type; the same type is always the same hue. Types are also named in the
 * legend and in each node's label, so colour is never the only way to tell them apart. */
const HUES = [262, 172, 28, 340, 205, 95, 48, 300];
export function hueOf(type: string): number {
  let h = 0;
  for (const ch of type.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HUES[h % HUES.length]!;
}
