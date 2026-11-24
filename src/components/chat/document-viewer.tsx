"use client";

import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { useParsed } from "@/lib/api/hooks";
import type { ViewerTarget } from "@/lib/answer-view";
import { describe } from "@/lib/api/errors";
import { buildSegments, rangesOf, windowAround } from "@/lib/segments";
import { cn } from "@/lib/utils";

const MORE = 30_000;

/**
 * The document a citation points into, opened at that place with the cited section softly marked
 * and the exact passage the answer used highlighted (Phase 8.2). The text is the engine's parsed
 * text, the same characters its citation offsets index into. Long documents open on a window
 * around the passage, with buttons to read earlier or later parts.
 */
export function DocumentViewer({
  workspaceId,
  target,
  onClose,
}: {
  workspaceId: string;
  target: ViewerTarget | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!target} onOpenChange={(open) => !open && onClose()}>
      {target ? <ViewerBody key={`${target.documentId}:${target.charStart}`} workspaceId={workspaceId} target={target} /> : null}
    </Sheet>
  );
}

function ViewerBody({ workspaceId, target }: { workspaceId: string; target: ViewerTarget }) {
  const parsed = useParsed(workspaceId, target.collectionId, target.documentId);
  const where = [target.page ? `Page ${target.page}` : null, target.headingPath.length ? target.headingPath.join(" › ") : null].filter(Boolean).join(" · ");
  return (
    <SheetContent
      title={target.title}
      description={where || "The passage the answer cited, marked in the document."}
      aria-label={`Source ${target.label}`}
      actions={<Badge tone="violet">{target.label}</Badge>}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {parsed.isPending ? (
          <div className="flex flex-col gap-2" role="status" aria-label="Loading the document">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-4" style={{ width: `${70 + ((i * 13) % 30)}%` }} />
            ))}
          </div>
        ) : parsed.isError ? (
          <ErrorState title="Could not open the document" message={describe(parsed.error).message} onRetry={() => parsed.refetch()} />
        ) : (
          <DocumentText text={parsed.data.text ?? ""} pages={parsed.data.pages} headings={parsed.data.headings} target={target} />
        )}
      </div>
    </SheetContent>
  );
}

export function DocumentText({
  text,
  pages,
  headings,
  target,
}: {
  text: string;
  pages: { page: number; char_start: number }[];
  headings: { char_start: number }[];
  /** The place to open at. Without one the text starts at the top and nothing is marked. */
  target?: Pick<ViewerTarget, "charStart" | "charEnd" | "passages">;
}) {
  const start = target?.charStart ?? 0;
  const end = target?.charEnd ?? 0;
  const initial = useMemo(() => windowAround(text, start, end), [text, start, end]);
  const [bounds, setBounds] = useState(initial);
  const first = useRef<HTMLElement | null>(null);

  const segments = useMemo(
    () =>
      buildSegments(text.slice(bounds.from, bounds.to), {
        offset: bounds.from,
        ranges: target ? rangesOf({ char_start: target.charStart, char_end: target.charEnd, passages: target.passages.map((p) => ({ char_start: p.char_start, char_end: p.char_end })) }) : [],
        pages,
        headings,
      }),
    [text, bounds, target, pages, headings],
  );
  const marked = segments.findIndex((s) => s.kind !== "plain");

  // bring the cited place into view once, when the text first shows
  useEffect(() => {
    first.current?.scrollIntoView?.({ block: "center" });
  }, []);

  if (!text) return <p className="text-sm text-muted">This document has no readable text.</p>;
  const hasPassage = segments.some((s) => s.kind === "passage");

  return (
    <div className="flex flex-col gap-3">
      {target && !hasPassage && marked === -1 ? (
        <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          The cited place is not in the text on file (the document may have been re-processed since). The start is shown.
        </p>
      ) : null}
      {bounds.from > 0 ? (
        <Button variant="outline" size="sm" className="self-center" onClick={() => setBounds((b) => ({ ...b, from: Math.max(b.from - MORE, 0) }))}>
          <ChevronUp aria-hidden className="size-4" /> Read earlier text
        </Button>
      ) : null}
      <article aria-label="Document text" className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
        {segments.map((segment, i) => (
          <span key={segment.start}>
            {segment.pageBefore ? (
              <span className="my-3 flex items-center gap-2 text-xs font-medium text-faint select-none" aria-hidden>
                <span className="h-px flex-1 bg-border" />
                <FileText className="size-3.5" /> Page {segment.pageBefore}
                <span className="h-px flex-1 bg-border" />
              </span>
            ) : null}
            {segment.kind === "plain" ? (
              <span className={cn(segment.heading && "font-semibold text-text")}>{segment.text}</span>
            ) : (
              <mark
                ref={i === marked ? (el) => void (first.current = el) : undefined}
                data-kind={segment.kind}
                className={cn(
                  "rounded-sm px-0.5 text-text",
                  segment.kind === "passage" ? "bg-accent text-accent-ink shadow-[0_0_0_2px_var(--accent)]" : "bg-primary-soft",
                  segment.heading && "font-semibold",
                )}
              >
                {segment.text}
              </mark>
            )}
          </span>
        ))}
      </article>
      {bounds.to < text.length ? (
        <Button variant="outline" size="sm" className="self-center" onClick={() => setBounds((b) => ({ ...b, to: Math.min(b.to + MORE, text.length) }))}>
          <ChevronDown aria-hidden className="size-4" /> Read later text
        </Button>
      ) : null}
    </div>
  );
}
