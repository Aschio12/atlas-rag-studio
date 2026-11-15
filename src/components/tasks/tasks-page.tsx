"use client";

import { ListChecks, RefreshCw } from "lucide-react";
import { useState } from "react";
import { TaskRow } from "@/components/tasks/task-row";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/states";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { describe } from "@/lib/api/errors";
import { useCancelRun, useEvalRuns, useJobs, useRetryJob, useRuns } from "@/lib/api/hooks";
import { buildFeed, type FeedItem } from "@/lib/feed";

type Filter = "all" | "active" | "failed";

const isActive = (i: FeedItem) => i.tone === "info" || (i.tone === "neutral" && i.label === "Queued");
const MATCH: Record<Filter, (i: FeedItem) => boolean> = {
  all: () => true,
  active: isActive,
  failed: (i) => i.tone === "danger",
};

/** Everything the engine is doing or has done for this workspace: documents, runs, evaluations. */
export function TasksPage({ workspaceId }: { workspaceId: string }) {
  const jobs = useJobs(workspaceId, 100);
  const runs = useRuns(workspaceId, { limit: 50 });
  const evals = useEvalRuns(workspaceId, 20);
  const retry = useRetryJob(workspaceId);
  const cancel = useCancelRun(workspaceId);
  const [filter, setFilter] = useState<Filter>("all");

  const everything = buildFeed({ jobs: jobs.data, runs: runs.data, evals: evals.data }, 300);
  const counts = { all: everything.length, active: everything.filter(MATCH.active).length, failed: everything.filter(MATCH.failed).length };
  const shown = everything.filter(MATCH[filter]);
  const loading = jobs.isPending && runs.isPending;
  const failed = jobs.isError && runs.isError;
  const refreshing = jobs.isFetching || runs.isFetching || evals.isFetching;
  const refresh = () => void Promise.all([jobs.refetch(), runs.refetch(), evals.refetch()]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tasks"
        description="Documents being processed, agent and research runs, and evaluations. Updates while you watch."
        actions={
          <Button variant="outline" size="sm" onClick={refresh} loading={refreshing} aria-label="Refresh tasks">
            {refreshing ? null : <RefreshCw aria-hidden className="size-3.5" />}
            Refresh
          </Button>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList aria-label="Filter tasks">
          <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
          <TabsTrigger value="active">In progress ({counts.active})</TabsTrigger>
          <TabsTrigger value="failed">Failed ({counts.failed})</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <LoadingRegion label="Loading tasks" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </LoadingRegion>
      ) : failed ? (
        <ErrorState title="Can't load tasks" message={describe(jobs.error).message} detail={describe(jobs.error).detail} onRetry={refresh} retrying={refreshing} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="size-6" aria-hidden />}
          title={filter === "all" ? "No tasks yet" : filter === "active" ? "Nothing in progress" : "Nothing has failed"}
          description={filter === "all" ? "Add a document to a project and its processing shows up here." : undefined}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((item) => (
            <li key={item.id}>
              <TaskRow
                item={item}
                busy={(retry.isPending && retry.variables === item.sourceId) || (cancel.isPending && cancel.variables === item.sourceId)}
                onRetry={(id) => retry.mutate(id, { onError: (e) => toast.error(describe(e).message) })}
                onCancel={(id) => cancel.mutate(id, { onError: (e) => toast.error(describe(e).message) })}
              />
            </li>
          ))}
        </ul>
      )}
      {(jobs.isError || runs.isError) && !failed ? (
        <p role="status" className="text-xs text-warning">
          Part of this list couldn&apos;t be loaded ({jobs.isError ? "documents" : "runs"}). Refresh to try again.
        </p>
      ) : null}
    </div>
  );
}
