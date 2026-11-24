/**
 * An agent's run as a timeline (Phase 8.4). The engine records one step each time the agent plans,
 * searches, grades what it found, rewrites a query, writes the answer or checks it. A step's
 * `tokens` are the run's running totals at that moment, so what one step cost is the difference
 * from the step before it.
 */
export type RawStep = {
  seq: number;
  kind: string;
  summary: string;
  tool?: string | null;
  input?: Record<string, unknown> | null;
  result_size?: number | null;
  latency_ms?: number | null;
  tokens?: Record<string, unknown> | null;
  data?: Record<string, unknown> | null;
};

export type TimelineStep = {
  seq: number;
  kind: string;
  label: string;
  summary: string;
  tool: string | null;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  details: { key: string; value: string }[];
};

export type Timeline = {
  steps: TimelineStep[];
  totalMs: number;
  promptTokens: number;
  completionTokens: number;
  toolCalls: number;
};

const LABELS: Record<string, string> = {
  route: "Route",
  plan: "Plan",
  search: "Search",
  grade: "Grade",
  rewrite: "Rewrite",
  widen: "Widen search",
  fallback: "Fall back",
  answer: "Answer",
  verify: "Verify",
  stop: "Stop",
  skip: "Skip",
  research: "Research",
  section: "Section",
  write: "Write",
  critic: "Review",
  summary: "Summary",
};

export const stepLabel = (kind: string) => LABELS[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1).replace(/_/g, " ");

const numberOf = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

const SHORT = 280;

function show(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value.length > SHORT ? `${value.slice(0, SHORT - 1)}…` : value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = JSON.stringify(value);
  return text.length > SHORT ? `${text.slice(0, SHORT - 1)}…` : text;
}

const humanKey = (key: string) => key.replace(/_/g, " ");

export function detailsOf(step: RawStep): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  for (const [key, value] of Object.entries(step.input ?? {})) out.push({ key: humanKey(key), value: show(value) });
  for (const [key, value] of Object.entries(step.data ?? {})) out.push({ key: humanKey(key), value: show(value) });
  if (step.result_size) out.push({ key: "result size", value: String(step.result_size) });
  return out;
}

export function timelineOf(raw: RawStep[]): Timeline {
  const sorted = [...raw].sort((a, b) => a.seq - b.seq);
  let prevPrompt = 0;
  let prevCompletion = 0;
  let toolCalls = 0;
  const steps = sorted.map((step) => {
    const prompt = numberOf(step.tokens?.prompt);
    const completion = numberOf(step.tokens?.completion);
    const promptTokens = prompt === undefined ? 0 : Math.max(prompt - prevPrompt, 0);
    const completionTokens = completion === undefined ? 0 : Math.max(completion - prevCompletion, 0);
    if (prompt !== undefined) prevPrompt = prompt;
    if (completion !== undefined) prevCompletion = completion;
    if (step.tool) toolCalls += 1;
    return {
      seq: step.seq,
      kind: step.kind,
      label: stepLabel(step.kind),
      summary: step.summary,
      tool: step.tool ?? null,
      latencyMs: step.latency_ms ?? 0,
      promptTokens,
      completionTokens,
      details: detailsOf(step),
    };
  });
  return {
    steps,
    totalMs: steps.reduce((sum, s) => sum + s.latencyMs, 0),
    promptTokens: prevPrompt,
    completionTokens: prevCompletion,
    toolCalls,
  };
}
