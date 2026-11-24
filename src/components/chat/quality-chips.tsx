"use client";

import { Gauge, ShieldCheck, Timer, Coins, type LucideIcon } from "lucide-react";
import { qualityChips, type AnswerView, type Chip } from "@/lib/answer-view";
import { HoverPreview } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const ICONS: Record<Chip["key"], LucideIcon> = { confidence: Gauge, faithfulness: ShieldCheck, latency: Timer, cost: Coins };

const TONES = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-3 text-muted",
} as const;

/** Confidence, the faithfulness check, time and cost under an answer (Phase 8.6). Each says what
 * it means on hover or focus. */
export function QualityChips({ view }: { view: Pick<AnswerView, "confidence" | "grounding" | "usage" | "abstained" | "refused" | "clientMs"> }) {
  const chips = qualityChips(view);
  if (chips.length === 0) return null;
  return (
    <ul aria-label="Answer quality" className="flex flex-wrap gap-1.5">
      {chips.map((chip) => {
        const Icon = ICONS[chip.key];
        return (
          <li key={chip.key}>
            <HoverPreview
              content={
                <div className="flex flex-col gap-0.5">
                  <p className="font-semibold text-text">{chip.label}</p>
                  <p className="text-muted">{chip.hint}</p>
                </div>
              }
            >
              <span tabIndex={0} className={cn("inline-flex cursor-help items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONES[chip.tone])}>
                <Icon aria-hidden className="size-3.5" />
                <span className="sr-only">{chip.label}: </span>
                {chip.value}
                <span className="sr-only">. {chip.hint}</span>
              </span>
            </HoverPreview>
          </li>
        );
      })}
    </ul>
  );
}
