"use client";

import { ArrowDown, ArrowRight, ArrowUp, Minus, Play, Plus, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { describe } from "@/lib/api/errors";
import { useConversation, useRerunSearch } from "@/lib/api/hooks";
import type { SearchRequest } from "@/lib/api/types";
import type { AnswerView } from "@/lib/answer-view";
import type { RetrievalTrace } from "@/lib/chat-stream";
import { formatDuration } from "@/lib/format";
import { compareRanked, funnelOf, optionsWith, sameToggles, scopeOf, togglesOf, tracesOf, type FunnelStage, type Movement, type Toggles } from "@/lib/inspector";
import { truncate } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Why an answer said what it said (Phase 8.3): a funnel from what each search found, through
 * fusion and reranking, to what was kept; a score bar for every passage; and a panel to run the
 * same search again with other settings and see what changes.
 */
export function RetrievalInspector({
  workspaceId,
  conversationId,
  view,
  onClose,
}: {
  workspaceId: string;
  conversationId: string | null;
  view: AnswerView | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!view} onOpenChange={(open) => !open && onClose()}>
      {view ? (
        <SheetContent title="Retrieval inspector" description="What was searched for, what was found, and what the answer was built from." className="w-[min(100vw,56rem)]">
          <Body workspaceId={workspaceId} conversationId={conversationId} view={view} />
        </SheetContent>
      ) : null}
    </Sheet>
  );
}

function Body({ workspaceId, conversationId, view }: { workspaceId: string; conversationId: string | null; view: AnswerView }) {
  // a live answer carries its trace; a saved one has to be fetched (it is large, so only on request)
  const needsFetch = !view.trace && !!view.id && !!conversationId;
  const conversation = useConversation(workspaceId, needsFetch ? conversationId : null, { trace: true });
  const trace = view.trace ?? (conversation.data?.messages.find((m) => m.id === view.id)?.retrieval_trace as RetrievalTrace | null | undefined) ?? null;

  if (needsFetch && conversation.isPending) {
    return (
      <div className="flex flex-col gap-3 p-5" role="status" aria-label="Loading the retrieval trace">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (needsFetch && conversation.isError) {
    return <div className="p-5"><ErrorState title="Could not load the trace" message={describe(conversation.error).message} onRetry={() => conversation.refetch()} /></div>;
  }
  if (!trace) {
    return (
      <div className="p-5 text-sm text-muted">
        <p className="font-medium text-text">There is no trace for this answer.</p>
        <p className="mt-1">It was saved without one, or no search ran for it (for example when it was refused before searching).</p>
      </div>
    );
  }
  return <TraceView workspaceId={workspaceId} trace={trace} />;
}

function TraceView({ workspaceId, trace }: { workspaceId: string; trace: RetrievalTrace }) {
  const traces = useMemo(() => tracesOf(trace), [trace]);
  const [index, setIndex] = useState(0);
  const current = traces[Math.min(index, traces.length - 1)]!;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
      {traces.length > 1 ? (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Which search">
          {traces.map((t, i) => (
            <Button key={t.label} variant={i === index ? "primary" : "outline"} size="sm" aria-pressed={i === index} onClick={() => setIndex(i)} className="max-w-full">
              <span className="truncate">{truncate(t.label, 48)}</span>
            </Button>
          ))}
        </div>
      ) : null}
      <header className="mb-4 flex flex-col gap-1">
        <p className="text-xs font-medium tracking-wide text-muted uppercase">Searched for</p>
        <p className="text-base font-medium break-words">{current.trace.query || "—"}</p>
        <p className="text-xs text-muted">
          {current.trace.total_ms !== undefined ? `${formatDuration(current.trace.total_ms)} in all · ` : ""}
          {scopeOf(current.trace).map((c) => c.name).join(", ") || "no project recorded"}
        </p>
      </header>
      <Funnel trace={current.trace} />
      <TryOtherSettings key={`${index}:${current.trace.query}`} workspaceId={workspaceId} trace={current.trace} />
    </div>
  );
}

// ---- the funnel ---------------------------------------------------------------------------------

export function Funnel({ trace, label = "Retrieval funnel" }: { trace: RetrievalTrace; label?: string }) {
  const stages = useMemo(() => funnelOf(trace), [trace]);
  const [chosen, setChosen] = useState<FunnelStage["key"] | null>(null);
  if (stages.length === 0) return <p className="text-sm text-muted">This trace has no stages to show.</p>;
  const active = stages.find((s) => s.key === chosen) ?? stages.at(-1)!;
  return (
    <section aria-label={label} className="flex flex-col gap-3">
      <ol className="flex flex-wrap items-stretch gap-1.5">
        {stages.map((stage, i) => (
          <li key={stage.key} className="flex items-center gap-1.5">
            {i > 0 ? <ArrowRight aria-hidden className="size-3.5 text-faint" /> : null}
            <button
              type="button"
              aria-pressed={stage.key === active.key}
              onClick={() => setChosen(stage.key)}
              className={cn(
                "flex flex-col rounded-lg border px-3 py-2 text-left transition-colors",
                stage.key === active.key ? "border-primary bg-primary-soft" : "border-border bg-surface hover:bg-surface-2",
              )}
            >
              <span className="text-xs text-muted">{stage.label}</span>
              <span className="text-lg leading-tight font-semibold">{stage.count}</span>
              {stage.tookMs !== null ? <span className="text-[11px] text-faint">{formatDuration(stage.tookMs)}</span> : null}
            </button>
          </li>
        ))}
      </ol>
      <StageList stage={active} />
    </section>
  );
}

function StageList({ stage }: { stage: FunnelStage }) {
  return (
    <div className="rounded-lg border border-border">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-2 px-3 py-2">
        <h3 className="text-sm font-semibold">{stage.label}</h3>
        {stage.note ? <p className="text-xs text-muted">{stage.note}</p> : null}
      </div>
      {stage.items.length === 0 ? (
        <p className="px-3 py-4 text-sm text-muted">Nothing to show for this stage.</p>
      ) : (
        <ol className="divide-y divide-border">
          {stage.items.map((it) => (
            <li key={`${it.chunkId}-${it.rank}`} className="grid grid-cols-[2rem_1fr] gap-x-2 px-3 py-2.5">
              <span className="pt-0.5 text-sm font-semibold text-muted tabular-nums">#{it.rank}</span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
                  <span className="truncate">{it.title}</span>
                  {it.page ? <span className="text-xs font-normal text-muted">page {it.page}</span> : null}
                  {it.note ? <Badge tone="outline">{it.note}</Badge> : null}
                </p>
                {it.score !== null ? (
                  <div className="my-1.5 flex items-center gap-2">
                    <div
                      role="meter"
                      aria-label={`Score of ${it.title}`}
                      aria-valuemin={0}
                      aria-valuemax={1}
                      aria-valuenow={Number(it.width.toFixed(3))}
                      aria-valuetext={`${it.score.toFixed(3)}, ${Math.round(it.width * 100)}% of the best in this stage`}
                      className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3"
                    >
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(it.width * 100, it.width > 0 ? 2 : 0)}%` }} />
                    </div>
                    <span className="w-14 text-right font-mono text-xs text-muted tabular-nums">{it.score.toFixed(3)}</span>
                  </div>
                ) : null}
                {it.preview ? <p className="text-xs break-words text-muted">{truncate(it.preview.replace(/\s+/g, " "), 180)}</p> : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---- trying other settings ----------------------------------------------------------------------

const SWITCHES: { key: keyof Pick<Toggles, "rerank" | "rewrite" | "multiQuery" | "hyde" | "stepBack" | "graph">; label: string; hint: string }[] = [
  { key: "rerank", label: "Rerank", hint: "A second model reorders the best candidates." },
  { key: "rewrite", label: "Rewrite the question", hint: "Make a follow-up stand on its own." },
  { key: "multiQuery", label: "Several phrasings", hint: "Search for a few versions of the question." },
  { key: "hyde", label: "Imagined answer (HyDE)", hint: "Search with a drafted answer instead." },
  { key: "stepBack", label: "Step back", hint: "Also search a more general question." },
  { key: "graph", label: "Knowledge graph", hint: "Add passages the entity graph points to." },
];

function TryOtherSettings({ workspaceId, trace }: { workspaceId: string; trace: RetrievalTrace }) {
  const original = useMemo(() => togglesOf(trace.options), [trace.options]);
  const [toggles, setToggles] = useState<Toggles>(original);
  const rerun = useRerunSearch(workspaceId);
  const scope = scopeOf(trace);
  const changed = !sameToggles(original, toggles);
  const set = <K extends keyof Toggles>(key: K, value: Toggles[K]) => setToggles((t) => ({ ...t, [key]: value }));

  const before = useMemo(() => funnelOf(trace).find((s) => s.key === "result")?.items ?? [], [trace]);
  const result = rerun.data;
  const after = useMemo(() => (result ? (funnelOf(result.trace as RetrievalTrace).find((s) => s.key === "result")?.items ?? []) : []), [result]);
  const titles = useMemo(() => new Map([...before, ...after].map((i) => [i.chunkId, i])), [before, after]);

  function run() {
    rerun.mutate({ ...(optionsWith(trace.options, toggles) as object), query: trace.query, collection_ids: scope.length ? scope.map((c) => c.id) : undefined } as SearchRequest);
  }

  return (
    <section aria-label="Try other settings" className="mt-6 flex flex-col gap-4 rounded-xl border border-border bg-surface-2 p-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Sparkles aria-hidden className="size-4 text-primary" /> Try other settings</h3>
        <p className="mt-0.5 text-xs text-muted">Runs the same search again, without saving it, and shows what changes. A follow-up&apos;s earlier turns are not included.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs font-medium">
          Search by
          <Select value={toggles.mode} onChange={(e) => set("mode", e.target.value as Toggles["mode"])}>
            <option value="hybrid">Meaning and keywords</option>
            <option value="dense">Meaning only</option>
            <option value="sparse">Keywords only</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Combine with
          <Select value={toggles.fusion} onChange={(e) => set("fusion", e.target.value as Toggles["fusion"])} disabled={toggles.mode !== "hybrid" && !toggles.graph}>
            <option value="rrf">Rank fusion (RRF)</option>
            <option value="weighted">Weighted scores</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Passages to keep
          <Select value={String(toggles.topK)} onChange={(e) => set("topK", Number(e.target.value))}>
            {[3, 5, 8, 10, 15, 20].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </Select>
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {SWITCHES.map((s) => (
          <label key={s.key} className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 text-sm hover:bg-surface-3">
            <input type="checkbox" checked={toggles[s.key]} onChange={(e) => set(s.key, e.target.checked)} className="mt-1 size-4 accent-[var(--primary)]" />
            <span>
              <span className="block font-medium">{s.label}</span>
              <span className="block text-xs text-muted">{s.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button onClick={run} loading={rerun.isPending}><Play aria-hidden className="size-4" /> {changed ? "Run again with these settings" : "Run again"}</Button>
        {changed ? <Button variant="ghost" onClick={() => setToggles(original)}>Reset</Button> : null}
      </div>
      {rerun.isError ? <p role="alert" className="text-sm text-danger">{describe(rerun.error).message}</p> : null}
      {result ? (
        <div className="flex flex-col gap-4" aria-live="polite">
          <Comparison rows={compareRanked(before, after)} lookup={titles} />
          <div>
            <h4 className="mb-2 text-sm font-semibold">New run</h4>
            <Funnel trace={result.trace as RetrievalTrace} label="New retrieval funnel" />
          </div>
        </div>
      ) : null}
    </section>
  );
}

const CHANGE = {
  same: { icon: Minus, label: "Same", tone: "neutral" },
  up: { icon: ArrowUp, label: "Up", tone: "success" },
  down: { icon: ArrowDown, label: "Down", tone: "warning" },
  new: { icon: Plus, label: "New", tone: "info" },
  dropped: { icon: Minus, label: "Dropped", tone: "danger" },
} as const;

export function Comparison({ rows, lookup }: { rows: Movement[]; lookup: Map<string, { title: string; page: number | null }> }) {
  if (rows.length === 0) return <p className="text-sm text-muted">Neither run kept any passages.</p>;
  const unchanged = rows.every((r) => r.change === "same");
  return (
    <div>
      <h4 className="mb-2 text-sm font-semibold">Compared with the original</h4>
      {unchanged ? <p className="mb-2 text-sm text-muted">The same passages, in the same order.</p> : null}
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th scope="col" className="py-1 pr-3 font-medium">Passage</th>
            <th scope="col" className="py-1 pr-3 font-medium">Before</th>
            <th scope="col" className="py-1 pr-3 font-medium">Now</th>
            <th scope="col" className="py-1 font-medium">Change</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => {
            const card = lookup.get(r.chunkId);
            const c = CHANGE[r.change];
            return (
              <tr key={r.chunkId}>
                <td className="max-w-0 truncate py-1.5 pr-3">{card?.title ?? "Unknown document"}{card?.page ? <span className="text-muted">, p. {card.page}</span> : null}</td>
                <td className="py-1.5 pr-3 tabular-nums">{r.before === null ? "—" : `#${r.before}`}</td>
                <td className="py-1.5 pr-3 tabular-nums">{r.after === null ? "—" : `#${r.after}`}</td>
                <td className="py-1.5">
                  <Badge tone={c.tone}><c.icon aria-hidden className="size-3" />{c.label}</Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
