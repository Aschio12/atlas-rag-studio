"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PageHeader } from "@/components/ui/states";
import { Badge } from "@/components/ui/badge";
import { describe } from "@/lib/api/errors";
import { useEvalRuns, useJobs, useRuns } from "@/lib/api/hooks";
import { ComingUp } from "./coming-up";
import { activityByDay, dayKey, MONTH_NAMES, monthGrid, WEEKDAYS } from "@/lib/calendar";
import { buildFeed } from "@/lib/feed";
import { plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * A month of what happened: the days documents were processed, runs finished and evaluations
 * scored, with the scheduled automations that are coming up underneath.
 */
export function CalendarPage({ workspaceId, today }: { workspaceId: string; today?: Date }) {
  const now = useMemo(() => today ?? new Date(), [today]);
  const jobs = useJobs(workspaceId, 100);
  const runs = useRuns(workspaceId, { limit: 100 });
  const evals = useEvalRuns(workspaceId, 50);
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [selected, setSelected] = useState<string>(dayKey(now));

  const days = monthGrid(cursor.year, cursor.month, now);
  const byDay = useMemo(
    () => activityByDay(buildFeed({ jobs: jobs.data, runs: runs.data, evals: evals.data }, 1000)),
    [jobs.data, runs.data, evals.data],
  );
  const step = (by: number) =>
    setCursor(({ year, month }) => {
      const d = new Date(year, month + by, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  const chosen = byDay.get(selected) ?? [];

  if (jobs.isPending && runs.isPending) {
    return (
      <LoadingRegion label="Loading the calendar" className="flex flex-col gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </LoadingRegion>
    );
  }
  if (jobs.isError && runs.isError) {
    return <ErrorState title="Can't load the calendar" message={describe(jobs.error).message} detail={describe(jobs.error).detail} onRetry={() => void jobs.refetch()} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Calendar" description="When things happened in this workspace, and what is scheduled next." />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight" aria-live="polite">
          {MONTH_NAMES[cursor.month]} {cursor.year}
        </h2>
        <div className="flex gap-1.5">
          <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => step(-1)}>
            <ChevronLeft aria-hidden className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setCursor({ year: now.getFullYear(), month: now.getMonth() });
              setSelected(dayKey(now));
            }}
          >
            Today
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => step(1)}>
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </div>
      </div>

      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">
          Activity in {MONTH_NAMES[cursor.month]} {cursor.year}
        </caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="pb-1 text-center text-xs font-medium text-muted">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 6 }, (_, week) => (
            <tr key={week}>
              {days.slice(week * 7, week * 7 + 7).map((day) => {
                const count = byDay.get(day.key)?.length ?? 0;
                const label = `${day.date.getDate()} ${MONTH_NAMES[day.date.getMonth()]}, ${count === 0 ? "no activity" : plural(count, "event")}`;
                return (
                  <td key={day.key} className="p-0">
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={selected === day.key}
                      aria-current={day.isToday ? "date" : undefined}
                      onClick={() => setSelected(day.key)}
                      className={cn(
                        "flex h-16 w-full flex-col items-start justify-between rounded-md border p-1.5 text-left text-sm transition-colors sm:h-20 sm:p-2",
                        day.inMonth ? "border-border bg-surface" : "border-transparent bg-transparent text-faint",
                        selected === day.key && "border-primary ring-2 ring-primary/25",
                        day.isToday && "font-semibold text-primary",
                      )}
                    >
                      <span>{day.date.getDate()}</span>
                      {count > 0 ? (
                        <span className="rounded-full bg-primary-soft px-1.5 text-[11px] font-medium text-primary-soft-ink">{count}</span>
                      ) : null}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <section aria-labelledby="day-title" className="flex flex-col gap-3">
        <h3 id="day-title" className="text-sm font-semibold text-muted">
          {selected}
        </h3>
        {chosen.length === 0 ? (
          <p className="text-sm text-muted">Nothing happened on this day.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {chosen.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2.5 text-sm">
                <Badge tone={item.tone}>{item.label}</Badge>
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                <span className="text-xs text-muted">{timeAgo(item.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <ComingUp workspaceId={workspaceId} />
    </div>
  );
}
