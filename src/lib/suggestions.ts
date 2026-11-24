/**
 * Starter questions for an empty chat (Phase 8.1). The engine has no endpoint that suggests
 * questions, so these are made here from what the workspace holds: a few that work for any
 * collection, worded with its name. After an answer, the engine's own `related` follow-ups are
 * used instead.
 */
export type SuggestionSource = { name: string; description?: string | null; document_count?: number | null };

const MAX = 4;

export function starterQuestions(collections: SuggestionSource[]): string[] {
  const filled = collections.filter((c) => (c.document_count ?? 1) > 0);
  if (filled.length === 0) return [];
  if (filled.length === 1) {
    const name = filled[0]!.name;
    return [`What is in ${name}?`, `Summarize the key points in ${name}.`, `What are the most important rules or deadlines in ${name}?`, `What questions does ${name} not answer?`];
  }
  const names = filled.slice(0, 3).map((c) => c.name);
  return [
    "What do my documents cover?",
    `Summarize ${names[0]}.`,
    `Compare ${names[0]} and ${names[1]}.`,
    "Which topics appear in more than one project?",
  ].slice(0, MAX);
}

/** Follow-ups to offer under the latest answer: what the engine suggested, tidied. */
export function followUps(related: string[], asked: string[]): string[] {
  const seen = new Set(asked.map((q) => q.trim().toLowerCase()));
  const out: string[] = [];
  for (const raw of related) {
    const q = raw.trim();
    const key = q.toLowerCase();
    if (!q || q.length > 200 || seen.has(key)) continue;
    seen.add(key);
    out.push(q);
    if (out.length === 3) break;
  }
  return out;
}
