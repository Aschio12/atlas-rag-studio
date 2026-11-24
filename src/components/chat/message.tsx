"use client";

import { AlertTriangle, Check, Copy, FileText, Microscope, OctagonAlert, RotateCcw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRun } from "@/lib/api/hooks";
import { targetOf, type AnswerView, type ViewerTarget } from "@/lib/answer-view";
import { citedLabels, labelNumber } from "@/lib/markdown";
import { cn } from "@/lib/utils";
import { AgentTimeline } from "./agent-timeline";
import { CitationChip } from "./citation-chip";
import { FeedbackControls } from "./feedback";
import { Markdown } from "./markdown";
import { QualityChips } from "./quality-chips";

export function UserMessage({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[min(85%,40rem)] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words text-primary-ink">{text}</p>
    </div>
  );
}

/** The agent's steps of an answer that was saved: fetched only when the reader asks. */
function SavedSteps({ workspaceId, runId }: { workspaceId: string; runId: string }) {
  const [open, setOpen] = useState(false);
  const run = useRun(workspaceId, open ? runId : null);
  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="self-start text-muted" onClick={() => setOpen(true)}>
        Show agent steps
      </Button>
    );
  }
  if (run.isPending) return <Spinner label="Loading the agent's steps" />;
  if (run.isError) return <p role="alert" className="text-sm text-danger">The agent&apos;s steps could not be loaded.</p>;
  return <AgentTimeline steps={run.data.steps} />;
}

export function AssistantMessage({
  view,
  workspaceId,
  conversationId,
  onOpenSource,
  onInspect,
  onAsk,
  onRetry,
  followUps = [],
  live,
}: {
  view: AnswerView;
  workspaceId: string;
  conversationId: string | null;
  onOpenSource: (target: ViewerTarget) => void;
  onInspect?: (view: AnswerView) => void;
  onAsk?: (question: string) => void;
  onRetry?: () => void;
  followUps?: string[];
  /** This is the answer being written now, not a saved one. */
  live?: boolean;
}) {
  const streaming = view.state === "streaming" || view.state === "waiting";
  const labels = citedLabels(view.text);
  const citedSources = labels.map((l) => targetOf(l, view)).filter((t): t is ViewerTarget => !!t);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(view.text.replace(/\s*\[S\d+(?:\s*,\s*S\d+)*\]/g, ""));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard refused: nothing to show, the text can still be selected */
    }
  }

  const citation = (label: string) => <CitationChip label={label} view={view} onOpen={onOpenSource} />;
  const hasAgent = view.steps.length > 0 || !!view.runId;

  return (
    <article aria-label="Answer" className="flex max-w-[min(100%,46rem)] flex-col gap-3" data-state={view.state}>
      {view.steps.length > 0 ? <AgentTimeline steps={view.steps} running={live && streaming} /> : null}
      {view.steps.length === 0 && view.runId && !live ? <SavedSteps workspaceId={workspaceId} runId={view.runId} /> : null}

      {view.state === "waiting" && !hasAgent ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted">
          <Spinner label="" className="size-4" /> {view.sources.length ? "Writing the answer…" : "Searching your documents…"}
        </p>
      ) : null}

      {view.text ? (
        <div className={cn("rounded-2xl rounded-bl-md border border-border bg-surface px-4 py-3 shadow-card", view.refused && "border-danger/40 bg-danger-soft", view.abstained && "bg-surface-2")}>
          <Markdown text={view.text} streaming={streaming} citation={citation} />
          {streaming ? <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-primary align-middle" /> : null}
        </div>
      ) : null}

      {view.state === "stopped" ? (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <Square aria-hidden className="size-3.5" /> Stopped. This answer was not saved.
        </p>
      ) : null}

      {view.state === "error" ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger/40 bg-danger-soft p-3 text-sm text-danger">
          <OctagonAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1">
            <p className="font-medium">The answer could not be finished.</p>
            <p>{view.error}</p>
          </div>
          {onRetry ? (
            <Button variant="outline" size="sm" onClick={onRetry}><RotateCcw aria-hidden className="size-3.5" /> Try again</Button>
          ) : null}
        </div>
      ) : null}

      {view.state === "done" && (view.abstained || view.refused) && view.reason ? (
        <p className="flex items-start gap-2 text-sm text-muted"><AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {view.reason}</p>
      ) : null}

      {view.state === "done" && view.warnings.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm text-warning">
          {view.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2"><AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" /> {w}</li>
          ))}
        </ul>
      ) : null}

      {citedSources.length > 0 && !streaming ? (
        <section aria-label="Sources" className="flex flex-wrap gap-1.5">
          {citedSources.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => onOpenSource(t)}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-1 text-xs text-muted transition-colors hover:border-primary hover:text-text"
            >
              <span className="grid size-4 shrink-0 place-items-center rounded-full bg-primary-soft text-[10px] font-semibold text-primary-soft-ink">{labelNumber(t.label)}</span>
              <FileText aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{t.title}{t.page ? `, p. ${t.page}` : ""}</span>
            </button>
          ))}
        </section>
      ) : null}

      {view.state === "done" ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <QualityChips view={view} />
        </div>
      ) : null}

      {view.state === "done" ? (
        <div className="flex flex-wrap items-center gap-1">
          {view.id && conversationId ? (
            <FeedbackControls workspaceId={workspaceId} conversationId={conversationId} messageId={view.id} value={view.feedback} sources={view.sources} />
          ) : null}
          <Button variant="ghost" size="sm" onClick={copy} className="gap-1.5 text-muted" aria-label="Copy the answer">
            {copied ? <Check aria-hidden className="size-3.5 text-success" /> : <Copy aria-hidden className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </Button>
          {onInspect && (view.sources.length > 0 || view.trace || view.id) ? (
            <Button variant="ghost" size="sm" onClick={() => onInspect(view)} className="gap-1.5 text-muted">
              <Microscope aria-hidden className="size-3.5" /> Inspect retrieval
            </Button>
          ) : null}
        </div>
      ) : null}

      {view.state === "done" && followUps.length > 0 && onAsk ? (
        <section aria-label="Follow-up questions" className="flex flex-wrap gap-2">
          {followUps.map((q) => (
            <button key={q} type="button" onClick={() => onAsk(q)} className="rounded-full border border-border-strong bg-surface px-3 py-1.5 text-left text-sm text-text transition-colors hover:bg-primary-soft">
              {q}
            </button>
          ))}
        </section>
      ) : null}
    </article>
  );
}
