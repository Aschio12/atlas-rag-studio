"use client";

import { Bot, BookCheck, ChevronRight, CircleStop, FilePenLine, GitFork, ListTree, PenLine, Search, SkipForward, Wrench, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { formatDuration } from "@/lib/format";
import { timelineOf, type RawStep, type TimelineStep } from "@/lib/timeline";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  route: GitFork,
  plan: ListTree,
  search: Search,
  grade: BookCheck,
  rewrite: FilePenLine,
  widen: Search,
  answer: PenLine,
  verify: BookCheck,
  stop: CircleStop,
  skip: SkipForward,
};

/**
 * What the agent did, step by step, with the time and tokens each step took (Phase 8.4). While an
 * answer is being written the steps arrive one at a time; each opens to show what went in and
 * what came out.
 */
export function AgentTimeline({ steps, running }: { steps: RawStep[]; running?: boolean }) {
  const timeline = timelineOf(steps);
  const [open, setOpen] = useState<number | null>(null);
  if (timeline.steps.length === 0 && !running) return null;
  return (
    <section aria-label="Agent steps" className="rounded-lg border border-border bg-surface-2 p-3">
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5 font-medium text-text">
          <Bot aria-hidden className="size-3.5" /> Agent steps
        </span>
        <span>{timeline.steps.length} {timeline.steps.length === 1 ? "step" : "steps"}</span>
        {timeline.totalMs > 0 ? <span>{formatDuration(timeline.totalMs)}</span> : null}
        {timeline.promptTokens + timeline.completionTokens > 0 ? <span>{(timeline.promptTokens + timeline.completionTokens).toLocaleString("en-US")} tokens</span> : null}
        {timeline.toolCalls > 0 ? <span>{timeline.toolCalls} tool {timeline.toolCalls === 1 ? "call" : "calls"}</span> : null}
      </header>
      <ol className="flex flex-col">
        {timeline.steps.map((step, i) => (
          <StepRow key={step.seq} step={step} last={i === timeline.steps.length - 1 && !running} expanded={open === step.seq} onToggle={() => setOpen(open === step.seq ? null : step.seq)} />
        ))}
        {running ? (
          <li className="flex items-center gap-3 py-1.5 pl-1 text-sm text-muted" role="status">
            <span aria-hidden className="size-2 animate-pulse rounded-full bg-primary" /> Working…
          </li>
        ) : null}
      </ol>
    </section>
  );
}

function StepRow({ step, last, expanded, onToggle }: { step: TimelineStep; last: boolean; expanded: boolean; onToggle: () => void }) {
  const Icon = ICONS[step.kind] ?? Wrench;
  const panel = `step-${step.seq}`;
  return (
    <li className="relative flex gap-3 pb-1">
      {!last ? <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-px bg-border" /> : null}
      <span aria-hidden className="relative z-10 mt-0.5 grid size-[27px] shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-ink">
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={panel}
          className="group flex w-full items-start gap-2 rounded-md px-1 py-1 text-left hover:bg-surface-3"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">{step.label}</span>
              {step.tool ? <Badge tone="outline">{step.tool}</Badge> : null}
              {step.latencyMs > 0 ? <span className="text-xs text-muted">{formatDuration(step.latencyMs)}</span> : null}
              {step.promptTokens + step.completionTokens > 0 ? (
                <span className="text-xs text-muted">{(step.promptTokens + step.completionTokens).toLocaleString("en-US")} tokens</span>
              ) : null}
            </span>
            <span className="mt-0.5 block text-sm break-words text-muted">{step.summary}</span>
          </span>
          <ChevronRight aria-hidden className={cn("mt-1 size-4 shrink-0 text-faint transition-transform", expanded && "rotate-90")} />
        </button>
        {expanded ? (
          <dl id={panel} className="mt-1 mb-2 ml-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md bg-surface px-3 py-2 text-xs">
            {step.details.length === 0 ? <dd className="col-span-2 text-muted">No further details were recorded.</dd> : null}
            {step.details.map((d, i) => (
              <div key={`${d.key}-${i}`} className="contents">
                <dt className="font-medium text-muted capitalize">{d.key}</dt>
                <dd className="font-mono break-words">{d.value}</dd>
              </div>
            ))}
            {step.promptTokens + step.completionTokens > 0 ? (
              <div className="contents">
                <dt className="font-medium text-muted">Tokens</dt>
                <dd className="font-mono">{step.promptTokens.toLocaleString("en-US")} in · {step.completionTokens.toLocaleString("en-US")} out</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </div>
    </li>
  );
}
