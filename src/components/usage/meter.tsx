import { AlertTriangle, OctagonAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** How much of a limit is used. A limit of 0 means there is none. Near or at the limit says so in
 * words and with an icon, never by colour alone. */
export function Meter({ label, used, limit, show = (n) => n.toLocaleString("en-US") }: { label: string; used: number; limit: number; show?: (n: number) => string }) {
  const share = limit > 0 ? Math.min(used / limit, 1) : 0;
  const state = limit === 0 ? "none" : used >= limit ? "full" : share >= 0.8 ? "near" : "ok";
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">
        {show(used)}
        {limit > 0 ? <span className="text-sm font-normal text-muted"> of {show(limit)}</span> : null}
      </p>
      {limit > 0 ? (
        <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)} aria-valuetext={`${show(used)} of ${show(limit)}`} className="mt-2 h-2 overflow-hidden rounded-full bg-primary-soft">
          <div className={cn("h-full rounded-full", state === "full" ? "bg-danger" : state === "near" ? "bg-warning" : "bg-primary")} style={{ width: `${share * 100}%` }} />
        </div>
      ) : (
        <p className="mt-2 text-xs text-faint">No limit set</p>
      )}
      {state === "full" ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger"><OctagonAlert aria-hidden className="size-3.5" /> Limit reached</p>
      ) : state === "near" ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-warning"><AlertTriangle aria-hidden className="size-3.5" /> Close to the limit</p>
      ) : null}
    </div>
  );
}
