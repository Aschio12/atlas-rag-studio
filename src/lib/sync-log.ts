/** What a connector's last sync did, read from the free-form `stats` the engine keeps. */
export const COUNT_KEYS = ["created", "updated", "unchanged", "skipped", "removed", "failed"] as const;

export type SyncEntry = { item: string; outcome: string; error?: string };

export function syncLog(stats: Record<string, unknown> | null | undefined) {
  const s = stats ?? {};
  const counts = Object.fromEntries(COUNT_KEYS.map((k) => [k, typeof s[k] === "number" ? (s[k] as number) : 0])) as Record<(typeof COUNT_KEYS)[number], number>;
  const raw = Array.isArray(s.log) ? (s.log as SyncEntry[]) : [];
  // failures first: they are why someone opens the log
  const entries = [...raw.filter((e) => e.error), ...raw.filter((e) => !e.error)];
  const warnings = Array.isArray(s.warnings) ? (s.warnings as unknown[]).filter((w): w is string => typeof w === "string") : [];
  return { counts, entries, warnings };
}
