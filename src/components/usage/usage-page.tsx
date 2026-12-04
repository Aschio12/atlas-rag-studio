"use client";

import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PageHeader } from "@/components/ui/states";
import { describe } from "@/lib/api/errors";
import { useWorkspaces } from "@/lib/api/hooks";
import { useUsage } from "@/lib/api/platform-hooks";
import { formatBytes } from "@/lib/format";
import { DailyBars, shortDay } from "./daily-bars";
import { FailedJobs } from "./failed-jobs";
import { Meter } from "./meter";

const KINDS = [
  { key: "question", title: "Questions", unit: "questions" },
  { key: "search", title: "Searches", unit: "searches" },
  { key: "upload", title: "Uploads", unit: "uploads" },
] as const;

/** What the workspace holds and asks, against its limits (Phase 10.2). Days are in UTC. */
export function UsagePage({ workspaceId }: { workspaceId: string }) {
  const usage = useUsage(workspaceId);
  const role = useWorkspaces().data?.find((w) => w.id === workspaceId)?.role;
  if (usage.isPending) {
    return (
      <LoadingRegion label="Loading usage" className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}
      </LoadingRegion>
    );
  }
  if (usage.isError) return <ErrorState title="Can't load usage" message={describe(usage.error).message} onRetry={() => usage.refetch()} />;
  const u = usage.data;
  const mb = 1024 * 1024;
  return (
    <div className="flex flex-col gap-7">
      <PageHeader title="Usage" description={u.limits.rate_per_minute ? `Up to ${u.limits.rate_per_minute} questions, searches and uploads a minute.` : "No per-minute limit is set."} />
      <section aria-label="Totals and limits" className="grid gap-3 sm:grid-cols-3">
        <Meter label="Documents" used={u.documents} limit={u.limits.documents} />
        <Meter label="Storage" used={u.storage_bytes} limit={u.limits.storage_mb * mb} show={formatBytes} />
        <Meter label="Questions today" used={u.today.question ?? 0} limit={u.limits.questions_per_day} />
      </section>
      <section aria-labelledby="daily-title" className="flex flex-col gap-3">
        <h2 id="daily-title" className="text-sm font-semibold">Per day</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {KINDS.map((k) => (
            <DailyBars key={k.key} title={k.title} unit={k.unit} points={u.daily.map((d) => ({ day: d.day, value: d[k.key] ?? 0 }))} />
          ))}
        </div>
        <details className="rounded-lg border border-border bg-surface px-4 py-2">
          <summary className="cursor-pointer text-sm font-medium">Show as a table</summary>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="py-1 font-medium">Day</th>
                {KINDS.map((k) => <th key={k.key} scope="col" className="py-1 text-right font-medium">{k.title}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {[...u.daily].reverse().map((d) => (
                <tr key={d.day}>
                  <td className="py-1">{shortDay(d.day)}</td>
                  {KINDS.map((k) => <td key={k.key} className="py-1 text-right">{d[k.key] ?? 0}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
      <FailedJobs workspaceId={workspaceId} canChange={!!role && role !== "viewer"} />
    </div>
  );
}
