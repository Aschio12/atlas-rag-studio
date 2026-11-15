"use client";

import { CheckCircle2, CircleAlert, FileClock, FlaskConical, Loader2, RotateCw, Sparkles, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { FeedItem, Tone } from "@/lib/feed";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_ICON = { ingest: FileClock, run: Sparkles, eval: FlaskConical } as const;
const KIND_LABEL = { ingest: "Document", run: "Run", eval: "Evaluation" } as const;
const TONE_ICON: Record<Tone, typeof CheckCircle2> = { success: CheckCircle2, danger: CircleAlert, info: Loader2, warning: CircleAlert, neutral: FileClock };

export function TaskRow({
  item,
  busy,
  onRetry,
  onCancel,
  now,
}: {
  item: FeedItem;
  busy?: boolean;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  now?: number;
}) {
  const Icon = KIND_ICON[item.kind];
  const StatusIcon = TONE_ICON[item.tone];
  return (
    <Card className="flex items-center gap-3.5 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-3 text-muted">
        <Icon aria-hidden className="size-4.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.title}</p>
        <p className="line-clamp-2 text-xs text-muted">{item.detail}</p>
        {item.tone === "info" && item.progress !== null ? (
          <div
            role="progressbar"
            aria-label={`Progress of ${item.title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={item.progress}
            className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-surface-3"
          >
            <div className="h-full rounded-full bg-info transition-[width]" style={{ width: `${item.progress}%` }} />
          </div>
        ) : null}
      </div>
      <div className="hidden flex-col items-end gap-1 sm:flex">
        <Badge tone={item.tone}>
          <StatusIcon aria-hidden className={cn("size-3", item.tone === "info" && "animate-spin")} />
          {item.label}
        </Badge>
        <span className="text-xs text-muted">
          {KIND_LABEL[item.kind]} · {timeAgo(item.at, now)}
        </span>
      </div>
      {item.action === "retry" ? (
        <Button variant="outline" size="sm" loading={busy} onClick={() => onRetry(item.sourceId)} aria-label={`Retry: ${item.title}`}>
          <RotateCw aria-hidden className="size-3.5" /> Retry
        </Button>
      ) : null}
      {item.action === "cancel" ? (
        <Button variant="outline" size="sm" loading={busy} onClick={() => onCancel(item.sourceId)} aria-label={`Cancel: ${item.title}`}>
          <XCircle aria-hidden className="size-3.5" /> Cancel
        </Button>
      ) : null}
    </Card>
  );
}
