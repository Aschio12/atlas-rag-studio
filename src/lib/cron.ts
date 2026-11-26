/**
 * Friendly schedules (Phase 9.4): the few shapes most people want, turned into the five-field
 * cron the engine runs, and read back into words. Anything else stays as typed.
 */
export type Schedule =
  | { kind: "hourly"; every: number }
  | { kind: "daily"; time: string }
  | { kind: "weekdays"; time: string }
  | { kind: "weekly"; day: number; time: string }
  | { kind: "custom"; cron: string };

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const HOURLY_CHOICES = [1, 2, 3, 4, 6, 8, 12];

function clock(time: string): { h: number; m: number } {
  const [h = "8", m = "0"] = time.split(":");
  return { h: Math.min(Math.max(Number(h) || 0, 0), 23), m: Math.min(Math.max(Number(m) || 0, 0), 59) };
}

export function toCron(s: Schedule): string {
  if (s.kind === "custom") return s.cron.trim().replace(/\s+/g, " ");
  if (s.kind === "hourly") return s.every === 1 ? "0 * * * *" : `0 */${s.every} * * *`;
  const { h, m } = clock(s.time);
  if (s.kind === "daily") return `${m} ${h} * * *`;
  if (s.kind === "weekdays") return `${m} ${h} * * 1-5`;
  return `${m} ${h} * * ${s.day}`;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function fromCron(cron: string): Schedule {
  let m: RegExpMatchArray | null;
  if (cron === "0 * * * *") return { kind: "hourly", every: 1 };
  if ((m = cron.match(/^0 \*\/(\d+) \* \* \*$/)) && HOURLY_CHOICES.includes(Number(m[1]))) return { kind: "hourly", every: Number(m[1]) };
  if ((m = cron.match(/^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5|[0-6])$/))) {
    const time = `${pad(Number(m[2]))}:${pad(Number(m[1]))}`;
    if (Number(m[1]) <= 59 && Number(m[2]) <= 23) {
      if (m[3] === "*") return { kind: "daily", time };
      if (m[3] === "1-5") return { kind: "weekdays", time };
      return { kind: "weekly", day: Number(m[3]), time };
    }
  }
  return { kind: "custom", cron };
}

export function describeSchedule(cron: string, timezone = "UTC"): string {
  const s = fromCron(cron);
  if (s.kind === "custom") return `On the schedule ${cron} (${timezone})`;
  if (s.kind === "hourly") return s.every === 1 ? "Every hour" : `Every ${s.every} hours`;
  if (s.kind === "daily") return `Every day at ${s.time} (${timezone})`;
  if (s.kind === "weekdays") return `Weekdays at ${s.time} (${timezone})`;
  return `Every ${DAYS[s.day]} at ${s.time} (${timezone})`;
}
