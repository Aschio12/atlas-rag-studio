"use client";

import type { AnswerView, ViewerTarget } from "@/lib/answer-view";
import { targetOf } from "@/lib/answer-view";
import { labelNumber } from "@/lib/markdown";
import { truncate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HoverPreview } from "@/components/ui/tooltip";

/**
 * The small numbered chip an answer shows in place of "[S1]" (Phase 8.2). Hover or focus shows
 * where it points; click opens the document at that passage. A label that names no source (the
 * engine removes those, but a saved message might predate that) shows as plain text.
 */
export function CitationChip({
  label,
  view,
  onOpen,
}: {
  label: string;
  view: Pick<AnswerView, "citations" | "sources">;
  onOpen: (target: ViewerTarget) => void;
}) {
  const target = targetOf(label, view);
  const number = labelNumber(label);
  if (!target) {
    return (
      <span className="inline-grid h-[1.35rem] min-w-[1.35rem] place-items-center rounded-full bg-surface-3 px-1 align-text-top text-[11px] font-semibold text-faint" title="This source is not available">
        {number}
      </span>
    );
  }
  const where = [target.page ? `Page ${target.page}` : null, target.headingPath.at(-1) ?? null].filter(Boolean).join(" · ");
  return (
    <HoverPreview
      content={
        <div className="flex flex-col gap-1">
          <p className="font-semibold text-text">{target.title}</p>
          {where ? <p className="text-muted">{where}</p> : null}
          {target.snippet ? <p className="text-muted italic">“{truncate(target.snippet.replace(/\s+/g, " "), 200)}”</p> : <p className="text-faint">Click to read the passage.</p>}
        </div>
      }
    >
      <button
        type="button"
        onClick={() => onOpen(target)}
        aria-label={`Source ${number}: ${target.title}${target.page ? `, page ${target.page}` : ""}. Open the document`}
        className={cn(
          "inline-grid h-[1.35rem] min-w-[1.35rem] cursor-pointer place-items-center rounded-full px-1 align-text-top text-[11px] font-semibold",
          "bg-primary-soft text-primary-soft-ink transition-colors hover:bg-primary hover:text-primary-ink",
        )}
      >
        {number}
      </button>
    </HoverPreview>
  );
}
