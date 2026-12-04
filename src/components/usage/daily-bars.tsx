"use client";

import { HoverPreview } from "@/components/ui/tooltip";

export type Point = { day: string; value: number };

export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * One kind of request per day, as its own small chart (one series, one colour, so no legend). The
 * value shows on hover or keyboard focus; the page's table has every number.
 */
export function DailyBars({ title, unit, points }: { title: string; unit: string; points: Point[] }) {
  const max = Math.max(...points.map((p) => p.value), 1);
  const total = points.reduce((sum, p) => sum + p.value, 0);
  return (
    <figure className="rounded-lg border border-border bg-surface p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted">{total.toLocaleString("en-US")} in {points.length} days · most in a day {Math.max(...points.map((p) => p.value), 0).toLocaleString("en-US")}</span>
      </figcaption>
      <ul aria-label={`${title} per day`} className="mt-3 flex h-24 items-end gap-0.5 border-b border-border-strong">
        {points.map((p) => (
          <li key={p.day} className="flex h-full min-w-0 flex-1">
            <HoverPreview content={<p className="font-medium">{shortDay(p.day)}: {p.value.toLocaleString("en-US")} {unit}</p>}>
              <button type="button" aria-label={`${shortDay(p.day)}: ${p.value} ${unit}`} className="flex h-full w-full cursor-default items-end justify-center">
                <span aria-hidden className="block w-full max-w-6 rounded-t-[4px] bg-primary" style={{ height: p.value ? `${Math.max((p.value / max) * 100, 3)}%` : 0 }} />
              </button>
            </HoverPreview>
          </li>
        ))}
      </ul>
      <div aria-hidden className="mt-1 flex justify-between text-[11px] text-faint">
        <span>{points[0] ? shortDay(points[0].day) : ""}</span>
        <span>{points.at(-1) ? shortDay(points.at(-1)!.day) : ""}</span>
      </div>
    </figure>
  );
}
