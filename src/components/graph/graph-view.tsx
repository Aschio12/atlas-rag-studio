"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Maximize2, Minus, Network, Plus, Search } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { describe } from "@/lib/api/errors";
import { entityQuery, useEntity, useGraphEntities, useGraphSummary } from "@/lib/api/hooks";
import { addDetail, addEntities, emptyGraph, hueOf, linksOf, radiusOf, typesOf, visible, type GNode, type GraphData } from "@/lib/graph";
import { layoutGraph, type Point } from "@/lib/graph-layout";
import { truncate } from "@/lib/format";
import { cn } from "@/lib/utils";

const W = 900;
const H = 560;

type Model = { graph: GraphData; positions: Record<string, Point> };
type View = { x: number; y: number; k: number };
const HOME: View = { x: 0, y: 0, k: 1 };

/** Change the graph and put every node where it belongs, keeping what was already placed. */
function grow(model: Model, change: (g: GraphData) => GraphData): Model {
  const graph = change(model.graph);
  const nodes = Object.values(graph.nodes).map((n) => ({ id: n.id, radius: radiusOf(n.mentions) }));
  const links = Object.values(graph.links).map((l) => ({ source: l.source, target: l.target }));
  return { graph, positions: layoutGraph(nodes, links, { width: W, height: H, previous: model.positions }) };
}

const fill = (type: string) => `hsl(${hueOf(type)} 62% 48%)`;

/**
 * A collection's knowledge graph (Phase 8.5): its best-connected entities to start with; click one
 * to load its relations (its neighbours join the picture) and see the passages that mention it.
 * The entity list beside it does the same without a pointer, so the graph is never the only way in.
 */
export function GraphView({ workspaceId, collectionId }: { workspaceId: string; collectionId: string }) {
  const qc = useQueryClient();
  const summary = useGraphSummary(workspaceId, collectionId);
  const [model, setModel] = useState<Model | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<View>(HOME);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const entities = useGraphEntities(workspaceId, collectionId, search);
  const detail = useEntity(workspaceId, collectionId, selected);

  // the first picture: the best-connected entities, placed once they arrive
  if (!model && summary.data && summary.data.top_entities.length > 0) {
    setModel(grow({ graph: emptyGraph, positions: {} }, (g) => addEntities(g, summary.data.top_entities)));
  }

  const expand = useCallback(
    async (id: string) => {
      setLoading(id);
      try {
        const loaded = await qc.fetchQuery(entityQuery(workspaceId, collectionId, id));
        setModel((m) => (m ? grow(m, (g) => addDetail(g, loaded)) : m));
      } catch (error) {
        toast.error("Could not load this entity", { description: describe(error).message });
      } finally {
        setLoading((current) => (current === id ? null : current));
      }
    },
    [qc, workspaceId, collectionId],
  );

  const select = useCallback(
    (id: string) => {
      setSelected(id);
      if (!model?.graph.nodes[id]?.expanded) void expand(id);
    },
    [expand, model],
  );

  const addAndSelect = (e: { id: string; name: string; type: string; mention_count: number; description: string; aliases: string[] }) => {
    setModel((m) => grow(m ?? { graph: emptyGraph, positions: {} }, (g) => addEntities(g, [e])));
    setSelected(e.id);
    void expand(e.id);
  };

  const shown = useMemo(() => (model ? visible(model.graph, hidden) : { nodes: [], links: [] }), [model, hidden]);
  const types = useMemo(() => (model ? typesOf(model.graph) : []), [model]);
  const neighbours = useMemo(() => {
    const ids = new Set<string>();
    if (model && selected) for (const l of linksOf(model.graph, selected)) ids.add(l.source === selected ? l.target : l.source);
    return ids;
  }, [model, selected]);

  if (summary.isPending) {
    return (
      <div role="status" aria-label="Loading the knowledge graph" className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  if (summary.isError) {
    return <ErrorState title="Can't load the knowledge graph" message={describe(summary.error).message} onRetry={() => summary.refetch()} />;
  }
  const s = summary.data;
  if (!s.config.enabled) {
    return <EmptyState icon={<Network className="size-5" />} title="No knowledge graph for this project" description="Turn on the graph when creating a project and the entities and relations in its documents are mapped here." />;
  }
  if (s.entities === 0) {
    const status = typeof s.state.status === "string" ? s.state.status : null;
    return (
      <EmptyState
        icon={<Network className="size-5" />}
        title={status === "building" ? "The graph is being built" : status === "failed" ? "The graph could not be built" : "The graph is empty"}
        description={status === "building" ? "Check back in a moment." : "Entities appear once the project's documents have been processed."}
      />
    );
  }

  const selectedNode = selected ? model?.graph.nodes[selected] : undefined;
  const zoom = (factor: number) => setView((v) => ({ ...v, k: Math.min(Math.max(v.k * factor, 0.4), 3) }));

  return (
    <section aria-label="Knowledge graph" className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {s.entities.toLocaleString("en-US")} entities · {s.relations.toLocaleString("en-US")} relations · {s.communities.toLocaleString("en-US")} communities. Click an entity to load its relations and see where it appears.
      </p>
      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_18rem]">
        <aside aria-label="Entities" className="flex flex-col gap-2">
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(query.trim());
            }}
            className="flex gap-1.5"
          >
            <Input aria-label="Find an entity" placeholder="Find an entity" value={query} onChange={(e) => setQuery(e.target.value)} />
            <Button type="submit" variant="outline" size="icon" aria-label="Search entities"><Search aria-hidden className="size-4" /></Button>
          </form>
          <div className="max-h-[28rem] overflow-y-auto rounded-lg border border-border bg-surface">
            {entities.isPending ? (
              <Skeleton className="m-2 h-24" />
            ) : entities.isError ? (
              <p role="alert" className="p-3 text-sm text-danger">{describe(entities.error).message}</p>
            ) : entities.data.length === 0 ? (
              <p className="p-3 text-sm text-muted">{search ? `No entity matches “${search}”.` : "No entities yet."}</p>
            ) : (
              <ul className="divide-y divide-border">
                {entities.data.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => addAndSelect(e)} aria-current={e.id === selected ? "true" : undefined} className={cn("flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-2", e.id === selected && "bg-primary-soft")}>
                      <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: fill(e.type) }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{e.name}</span>
                        <span className="block text-xs text-muted">{e.type} · {e.mention_count} {e.mention_count === 1 ? "mention" : "mentions"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Entity types">
            {types.map(({ type, count }) => (
              <button
                key={type}
                type="button"
                aria-pressed={!hidden.has(type)}
                onClick={() => setHidden((h) => { const next = new Set(h); if (!next.delete(type)) next.add(type); return next; })}
                className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", hidden.has(type) ? "border-border text-faint line-through" : "border-border-strong bg-surface text-text")}
              >
                <span aria-hidden className="size-2.5 rounded-full" style={{ background: fill(type) }} />
                {type} <span className="text-muted">{count}</span>
              </button>
            ))}
            <span className="ml-auto flex gap-1">
              <Button variant="outline" size="icon-sm" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus aria-hidden className="size-4" /></Button>
              <Button variant="outline" size="icon-sm" aria-label="Zoom out" onClick={() => zoom(0.8)}><Minus aria-hidden className="size-4" /></Button>
              <Button variant="outline" size="icon-sm" aria-label="Reset the view" onClick={() => setView(HOME)}><Maximize2 aria-hidden className="size-4" /></Button>
            </span>
          </div>
          <Canvas
            nodes={shown.nodes}
            links={shown.links}
            positions={model?.positions ?? {}}
            selected={selected}
            neighbours={neighbours}
            loading={loading}
            view={view}
            onView={setView}
            onSelect={select}
          />
        </div>

        <aside aria-label="Selected entity" aria-live="polite" className="rounded-lg border border-border bg-surface p-4">
          {selectedNode ? (
            <Details node={selectedNode} detail={detail} loading={loading === selectedNode.id} onSelect={select} />
          ) : (
            <p className="text-sm text-muted">Select an entity to see what it is, how it connects and which passages mention it.</p>
          )}
        </aside>
      </div>
    </section>
  );
}

function Canvas({
  nodes,
  links,
  positions,
  selected,
  neighbours,
  loading,
  view,
  onView,
  onSelect,
}: {
  nodes: GNode[];
  links: { id: string; source: string; target: string; predicate: string }[];
  positions: Record<string, Point>;
  selected: string | null;
  neighbours: Set<string>;
  loading: string | null;
  view: View;
  onView: (v: View) => void;
  onSelect: (id: string) => void;
}) {
  const drag = useRef<{ x: number; y: number; view: View; scale: number } | null>(null);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="group"
      aria-label={`Graph of ${nodes.length} entities`}
      className="h-auto w-full touch-none rounded-lg border border-border bg-surface select-none"
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget && !(e.target as Element).hasAttribute("data-background")) return;
        const box = e.currentTarget.getBoundingClientRect();
        drag.current = { x: e.clientX, y: e.clientY, view, scale: box.width ? W / box.width : 1 };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) onView({ ...d.view, x: d.view.x + (e.clientX - d.x) * d.scale, y: d.view.y + (e.clientY - d.y) * d.scale });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <rect data-background width={W} height={H} fill="transparent" className="cursor-grab active:cursor-grabbing" />
      <g data-testid="viewport" transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
        <g stroke="var(--border-strong)" strokeWidth={1.2}>
          {links.map((l) => {
            const a = positions[l.source];
            const b = positions[l.target];
            if (!a || !b) return null;
            const near = l.source === selected || l.target === selected;
            return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeOpacity={selected ? (near ? 0.95 : 0.2) : 0.55} strokeWidth={near ? 2 : 1.2} stroke={near ? "var(--primary)" : undefined}><title>{l.predicate}</title></line>;
          })}
        </g>
        <g>
          {links.filter((l) => l.source === selected || l.target === selected).map((l) => {
            const a = positions[l.source];
            const b = positions[l.target];
            if (!a || !b) return null;
            return <text key={`t-${l.id}`} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 4} textAnchor="middle" fontSize={10} fill="var(--text-muted)" className="pointer-events-none" style={{ paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 3 }}>{l.predicate.replace(/_/g, " ")}</text>;
          })}
        </g>
        {nodes.map((n) => {
          const p = positions[n.id];
          if (!p) return null;
          const r = radiusOf(n.mentions);
          const on = n.id === selected;
          const dim = selected !== null && !on && !neighbours.has(n.id);
          return (
            <g
              key={n.id}
              transform={`translate(${p.x} ${p.y})`}
              role="button"
              tabIndex={0}
              aria-label={`${n.name}, ${n.type}, ${n.mentions} ${n.mentions === 1 ? "mention" : "mentions"}`}
              aria-pressed={on}
              onClick={() => onSelect(n.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(n.id);
                }
              }}
              className="cursor-pointer outline-none focus-visible:[&>circle]:stroke-[var(--ring)]"
              opacity={dim ? 0.35 : 1}
            >
              <circle r={r} fill={fill(n.type)} stroke={on ? "var(--text)" : "var(--surface)"} strokeWidth={on ? 3 : 2} className={cn(loading === n.id && "animate-pulse")} />
              <text y={r + 12} textAnchor="middle" fontSize={11} fontWeight={on ? 700 : 500} fill="var(--text)" className="pointer-events-none" style={{ paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 3 }}>
                {truncate(n.name, 22)}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

function Details({ node, detail, loading, onSelect }: { node: GNode; detail: ReturnType<typeof useEntity>; loading: boolean; onSelect: (id: string) => void }) {
  const d = detail.data;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold break-words">{node.name}</h3>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <Badge tone="violet">{node.type}</Badge>
          <Badge>{node.mentions} {node.mentions === 1 ? "mention" : "mentions"}</Badge>
        </div>
        {node.description ? <p className="mt-2 text-sm text-muted">{node.description}</p> : null}
        {node.aliases.length > 0 ? <p className="mt-2 text-xs text-muted">Also called {node.aliases.join(", ")}</p> : null}
      </div>
      {detail.isPending && loading ? (
        <Skeleton className="h-24" />
      ) : detail.isError ? (
        <p role="alert" className="text-sm text-danger">{describe(detail.error).message}</p>
      ) : d ? (
        <>
          <section aria-label="Relations">
            <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">Relations ({d.relations.length})</h4>
            {d.relations.length === 0 ? (
              <p className="text-sm text-muted">No relations were found for it.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {d.relations.slice(0, 12).map((r) => {
                  const outgoing = r.source_id === node.id;
                  const otherId = outgoing ? r.target_id : r.source_id;
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => onSelect(otherId)} className="w-full rounded-md px-2 py-1 text-left text-sm hover:bg-surface-2">
                        <span className="text-muted">{outgoing ? "" : "← "}{r.predicate.replace(/_/g, " ")}{outgoing ? " →" : ""}</span> <span className="font-medium">{outgoing ? r.target : r.source}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section aria-label="Where it appears">
            <h4 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">Where it appears ({d.mentions.length})</h4>
            {d.mentions.length === 0 ? (
              <p className="text-sm text-muted">No passages are linked to it.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {d.mentions.slice(0, 8).map((m) => (
                  <li key={m.chunk_id} className="rounded-md border border-border bg-surface-2 p-2.5">
                    <p className="text-xs font-medium">{m.title}{m.page ? <span className="text-muted">, page {m.page}</span> : null}</p>
                    <p className="mt-1 text-xs break-words text-muted">{truncate(m.excerpt.replace(/\s+/g, " "), 220)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
