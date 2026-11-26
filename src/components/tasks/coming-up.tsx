"use client";

import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { useAutomations } from "@/lib/api/automation-hooks";
import { parseEngineTime } from "@/lib/calendar";

/** The next time each scheduled automation will run, soonest first. */
export function ComingUp({ workspaceId }: { workspaceId: string }) {
  const automations = useAutomations(workspaceId);
  const upcoming = (automations.data ?? [])
    .filter((a) => a.enabled && a.next_run_at)
    .map((a) => ({ id: a.id, name: a.name, at: parseEngineTime(a.next_run_at!) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, 8);
  return (
    <section aria-labelledby="coming-title" className="flex flex-col gap-2">
      <h2 id="coming-title" className="text-sm font-semibold">Coming up</h2>
      {upcoming.length === 0 ? (
        <p className="text-sm text-muted">
          {automations.isError ? "Scheduled automations could not be loaded." : "Nothing is scheduled."}{" "}
          <Link href={`/w/${workspaceId}/projects?tab=automations`} className="text-primary underline">Automations</Link>
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {upcoming.map((u) => (
            <li key={u.id} className="flex items-center gap-2.5 rounded-md border border-border bg-surface px-3 py-2 text-sm">
              <CalendarClock aria-hidden className="size-4 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">{u.name}</span>
              <span className="text-xs text-muted">{u.at.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
