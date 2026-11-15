import type { FeedItem } from "./feed";

export type Day = { key: string; date: Date; inMonth: boolean; isToday: boolean };

/** "2026-11-05", in the viewer's own time zone: a run at 23:30 belongs to the day it felt like. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseEngineTime(iso: string): Date {
  // the engine's timestamps carry no zone and mean UTC
  return new Date(/Z$|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
}

/** Six weeks (42 days) covering a month, weeks starting on Monday, with the days of the
 * neighbouring months that fill the first and last row. `month` is 0-11. */
export function monthGrid(year: number, month: number, today: Date = new Date()): Day[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const todayKey = dayKey(today);
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(year, month, 1 - offset + i);
    const key = dayKey(date);
    return { key, date, inMonth: date.getMonth() === month, isToday: key === todayKey };
  });
}

export function activityByDay(items: FeedItem[]): Map<string, FeedItem[]> {
  const out = new Map<string, FeedItem[]>();
  for (const item of items) {
    const key = dayKey(parseEngineTime(item.at));
    out.set(key, [...(out.get(key) ?? []), item]);
  }
  return out;
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
