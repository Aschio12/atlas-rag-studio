"use client";

import { RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { describe } from "@/lib/api/errors";
import { useDeadLetter, useDeadLetterActions } from "@/lib/api/platform-hooks";
import { plural, timeAgo } from "@/lib/format";

/** Documents whose processing used up its attempts (the dead-letter queue, Phase 10.5). */
export function FailedJobs({ workspaceId, canChange }: { workspaceId: string; canChange: boolean }) {
  const dead = useDeadLetter(workspaceId);
  const { retryAll, discard } = useDeadLetterActions(workspaceId);
  const failed = (e: unknown) => toast.error(describe(e).message);
  return (
    <section aria-labelledby="failed-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="failed-title" className="text-sm font-semibold">Failed processing</h2>
        {canChange && dead.data && dead.data.total > 0 ? (
          <Button variant="outline" size="sm" loading={retryAll.isPending} onClick={() => retryAll.mutate(undefined, { onSuccess: (r) => toast.success(`Trying ${plural(r.retried, "document")} again`), onError: failed })}>
            <RotateCw aria-hidden className="size-3.5" /> Retry all
          </Button>
        ) : null}
      </div>
      {dead.isPending ? (
        <Skeleton className="h-16" />
      ) : dead.isError ? (
        <p role="alert" className="text-sm text-danger">{describe(dead.error).message}</p>
      ) : dead.data.total === 0 ? (
        <p className="text-sm text-muted">Nothing has failed for good.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {dead.data.items.map((job) => (
            <li key={job.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{job.document_title}</p>
                <p className="text-xs break-words text-danger">{job.error ?? "No reason recorded"}</p>
                <p className="text-xs text-muted">{plural(job.attempts, "attempt")} · {timeAgo(job.created_at)}</p>
              </div>
              {canChange ? (
                <Button variant="ghost" size="icon-sm" aria-label={`Discard the failed job for ${job.document_title}`} onClick={() => discard.mutate(job.id, { onError: failed })}>
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
