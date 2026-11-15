import { Activity, CheckCircle2, CircleAlert, FileClock, FlaskConical, Loader2, RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import type { FeedItem, Tone } from "@/lib/feed";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_ICON = { ingest: FileClock, run: Sparkles, eval: FlaskConical } as const;
const TONE_ICON: Record<Tone, typeof CheckCircle2> = {
  success: CheckCircle2,
  danger: CircleAlert,
  info: Loader2,
  warning: CircleAlert,
  neutral: Activity,
};
const TONE_TEXT: Record<Tone, string> = {
  success: "text-success",
  danger: "text-danger",
  info: "text-info",
  warning: "text-warning",
  neutral: "text-muted",
};

export function FeedSkeleton() {
  return (
    <LoadingRegion label="Loading activity" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-3 rounded-lg border border-border bg-surface p-4">
          <Skeleton className="size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </LoadingRegion>
  );
}

/** What has been happening lately: documents processed, agents and research run, evaluations scored. */
export function ActivityFeed({
  items,
  loading,
  error,
  refreshing,
  onRefresh,
  tasksHref,
  now,
}: {
  items: FeedItem[];
  loading: boolean;
  error?: { message: string; detail?: string } | null;
  refreshing?: boolean;
  onRefresh: () => void;
  tasksHref: string;
  now?: number;
}) {
  return (
    <aside aria-labelledby="feed-title" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="feed-title" className="text-lg font-semibold tracking-tight">
            Activity
          </h2>
          <p className="text-sm text-muted">What happened lately</p>
        </div>
        <Button variant="secondary" size="sm" onClick={onRefresh} loading={refreshing} aria-label="Refresh activity">
          {refreshing ? null : <RefreshCw aria-hidden className="size-3.5" />}
          Refresh
        </Button>
      </div>

      {loading ? (
        <FeedSkeleton />
      ) : error ? (
        <ErrorState title="Can't load activity" message={error.message} detail={error.detail} onRetry={onRefresh} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Activity className="size-6" aria-hidden />}
          title="Nothing yet"
          description="Add a document or ask a question and it will show up here."
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => {
            const Icon = KIND_ICON[item.kind];
            const StatusIcon = TONE_ICON[item.tone];
            return (
              <li key={item.id}>
                <Card className="flex gap-3 p-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-muted">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">{item.detail}</p>
                    {item.progress !== null && item.tone === "info" ? (
                      <div
                        role="progressbar"
                        aria-label="Progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.progress}
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3"
                      >
                        <div className="h-full rounded-full bg-info transition-[width]" style={{ width: `${item.progress}%` }} />
                      </div>
                    ) : null}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <Badge tone={item.tone}>
                        <StatusIcon aria-hidden className={cn("size-3", item.tone === "info" && "animate-spin")} />
                        {item.label}
                      </Badge>
                      <span className={cn("text-xs", TONE_TEXT.neutral)}>{timeAgo(item.at, now)}</span>
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Link href={tasksHref} className="text-sm font-medium text-primary hover:underline">
        See all tasks
      </Link>
    </aside>
  );
}
