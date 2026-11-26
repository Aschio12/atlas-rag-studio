"use client";

import { ArrowLeft, Square } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentTimeline } from "@/components/chat/agent-timeline";
import { CitationChip } from "@/components/chat/citation-chip";
import { DocumentViewer } from "@/components/chat/document-viewer";
import { Markdown } from "@/components/chat/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PageHeader } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import type { ViewerTarget } from "@/lib/answer-view";
import { describe } from "@/lib/api/errors";
import { useCancelRun, useRun } from "@/lib/api/hooks";
import type { CitationInfo, SourceInfo } from "@/lib/chat-stream";

type Note = { role: string; text: string };

const TONE: Record<string, "success" | "danger" | "info" | "neutral"> = { done: "success", failed: "danger", running: "info", queued: "neutral", cancelled: "neutral" };

/** One run of a team (or an agent or research job): what each role said, the steps, the result. */
export function RunTranscript({ workspaceId, runId }: { workspaceId: string; runId: string }) {
  const run = useRun(workspaceId, runId, { live: true });
  const cancel = useCancelRun(workspaceId);
  const [viewing, setViewing] = useState<ViewerTarget | null>(null);

  if (run.isPending) return <LoadingRegion label="Loading the run" className="flex flex-col gap-4"><Skeleton className="h-16" /><Skeleton className="h-72" /></LoadingRegion>;
  if (run.isError) return <ErrorState title="Can't load this run" message={describe(run.error).message} onRetry={() => run.refetch()} />;

  const r = run.data;
  const working = r.status === "running" || r.status === "queued";
  // a team's shared notes are under `team.scratchpad` in its result
  const result = (r.result ?? {}) as { answer?: string; citations?: CitationInfo[]; sources?: SourceInfo[]; team?: { scratchpad?: Note[] } };
  const notes = result.team?.scratchpad ?? [];
  const view = { citations: result.citations ?? [], sources: result.sources ?? [] };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader
        title={r.kind === "team" ? "Team run" : r.kind === "research" ? "Research run" : "Agent run"}
        description={r.question}
        actions={
          <>
            <Badge tone={TONE[r.status] ?? "neutral"} dot>{r.status}</Badge>
            {working ? (
              <Button variant="outline" size="sm" loading={cancel.isPending} onClick={() => cancel.mutate(r.id, { onError: (e) => toast.error(describe(e).message) })}>
                <Square aria-hidden className="size-3.5" /> Cancel
              </Button>
            ) : null}
            <Button asChild variant="ghost" size="sm">
              <Link href={`/w/${workspaceId}/projects?tab=teams`}><ArrowLeft aria-hidden className="size-4" /> Teams</Link>
            </Button>
          </>
        }
      />
      {working ? (
        <div role="progressbar" aria-label="Run progress" aria-valuenow={r.progress} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(r.progress, 4)}%` }} />
        </div>
      ) : null}
      {r.error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{r.error}</p> : null}

      <AgentTimeline steps={r.steps} running={working} />

      {notes.length > 0 ? (
        <section aria-labelledby="transcript-title" className="flex flex-col gap-2">
          <h2 id="transcript-title" className="text-sm font-semibold">Transcript</h2>
          <ol className="flex flex-col gap-2">
            {notes.map((note, i) => (
              <li key={i} className="rounded-lg border border-border bg-surface p-3">
                <p className="text-xs font-semibold text-primary">{note.role}</p>
                <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{note.text}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {result.answer ? (
        <section aria-labelledby="result-title" className="flex flex-col gap-2">
          <h2 id="result-title" className="text-sm font-semibold">Result</h2>
          <div className="rounded-xl border border-border bg-surface p-5 shadow-card">
            <Markdown text={result.answer} citation={(label) => <CitationChip label={label} view={view} onOpen={setViewing} />} />
          </div>
        </section>
      ) : null}
      <DocumentViewer workspaceId={workspaceId} target={viewing} onClose={() => setViewing(null)} />
    </div>
  );
}
