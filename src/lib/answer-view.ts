/**
 * One shape for an answer, whether it is still streaming (a `Turn`) or saved (a message from the
 * conversation endpoint), so the chat renders both the same way. Also the quality chips of 8.6.
 */
import type { ChatMessage } from "./api/types";
import type { CitationInfo, Confidence, Grounding, RetrievalTrace, SourceInfo, StepInfo, Turn, Usage } from "./chat-stream";
import { formatDuration, formatMoney, formatPercent } from "./format";

export type AnswerView = {
  /** The saved message's id; null while it is still being written. */
  id: string | null;
  text: string;
  state: "waiting" | "streaming" | "done" | "stopped" | "error";
  error: string | null;
  citations: CitationInfo[];
  sources: SourceInfo[];
  confidence: Confidence | null;
  grounding: Grounding | null;
  usage: Usage | null;
  abstained: boolean;
  refused: boolean;
  reason: string | null;
  related: string[];
  warnings: string[];
  steps: StepInfo[];
  trace: RetrievalTrace | null;
  runId: string | null;
  model: string | null;
  feedback: -1 | 0 | 1 | null;
  /** Milliseconds from sending to the first word and to the last, measured in the browser. */
  clientMs: { firstToken: number | null; total: number | null };
};

const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const asStrings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function fromTurn(turn: Turn): AnswerView {
  const done = turn.done;
  const retrieval = turn.retrieval;
  return {
    id: done?.message_id ?? null,
    text: turn.text,
    state: turn.status,
    error: turn.error?.message ?? null,
    citations: turn.citations,
    sources: done?.sources ?? retrieval?.sources ?? [],
    confidence: done?.confidence ?? retrieval?.confidence ?? null,
    grounding: done?.grounding ?? null,
    usage: done?.usage ?? null,
    abstained: !!done?.abstained,
    refused: !!done?.refused,
    reason: done?.reason ?? null,
    related: done?.related ?? [],
    warnings: done?.warnings ?? retrieval?.warnings ?? [],
    steps: turn.steps,
    trace: done?.retrieval_trace ?? null,
    runId: done?.run_id ?? null,
    model: done?.model ?? null,
    feedback: null,
    clientMs: {
      firstToken: turn.firstTokenAt === null ? null : turn.firstTokenAt - turn.startedAt,
      total: turn.finishedAt === null ? null : turn.finishedAt - turn.startedAt,
    },
  };
}

export function fromMessage(message: ChatMessage): AnswerView {
  const meta = asRecord(message.metadata);
  const feedback = message.feedback === 1 || message.feedback === -1 || message.feedback === 0 ? message.feedback : null;
  return {
    id: message.id,
    text: message.content,
    state: "done",
    error: null,
    citations: (message.citations ?? []) as unknown as CitationInfo[],
    sources: Array.isArray(meta.sources) ? (meta.sources as SourceInfo[]) : [],
    confidence: (meta.confidence as Confidence | undefined) ?? null,
    grounding: (meta.grounding as Grounding | undefined) ?? null,
    usage: (message.usage as Usage | null) ?? null,
    abstained: !!meta.abstained,
    refused: !!meta.refused,
    reason: typeof meta.reason === "string" ? meta.reason : null,
    related: asStrings(meta.related),
    warnings: asStrings(meta.warnings),
    steps: [],
    trace: (message.retrieval_trace as RetrievalTrace | null) ?? null,
    runId: typeof meta.run_id === "string" ? meta.run_id : null,
    model: typeof meta.model === "string" ? meta.model : null,
    feedback,
    clientMs: { firstToken: null, total: null },
  };
}

// ---- 8.6: the chips under an answer -------------------------------------------------------------

export type Tone = "success" | "warning" | "danger" | "neutral";
export type Chip = { key: "confidence" | "faithfulness" | "latency" | "cost"; label: string; value: string; tone: Tone; hint: string };

const LEVEL_TONE: Record<string, Tone> = { high: "success", medium: "warning", low: "danger", none: "danger" };
const LEVEL_WORD: Record<string, string> = { high: "High", medium: "Medium", low: "Low", none: "Very low" };

export function confidenceChip(confidence: Confidence | null): Chip | null {
  if (!confidence) return null;
  const level = String(confidence.level);
  return {
    key: "confidence",
    label: "Confidence",
    value: `${LEVEL_WORD[level] ?? level} · ${formatPercent(confidence.score)}`,
    tone: LEVEL_TONE[level] ?? "neutral",
    hint: confidence.reasons?.length ? confidence.reasons.join(" ") : "How well the passages found cover the question.",
  };
}

/** The faithfulness check: is every sentence cited, and does each citation say what the sentence says? */
export function faithfulnessChip(grounding: Grounding | null, opts: { abstained?: boolean } = {}): Chip | null {
  if (opts.abstained) return null;
  if (!grounding) return { key: "faithfulness", label: "Faithfulness", value: "Not checked", tone: "neutral", hint: "This answer was saved without a citation check." };
  const invalid = grounding.invalid?.length ?? 0;
  const uncited = grounding.uncited?.length ?? 0;
  const weak = grounding.weak?.length ?? 0;
  const score = grounding.score;
  const problems = [
    invalid ? `${invalid} citation${invalid === 1 ? "" : "s"} named no source and ${invalid === 1 ? "was" : "were"} removed` : "",
    uncited ? `${uncited} sentence${uncited === 1 ? " has" : "s have"} no citation` : "",
    weak ? `${weak} citation${weak === 1 ? " does" : "s do"} not match its sentence` : "",
  ].filter(Boolean);
  if (score === null || score === undefined) {
    return { key: "faithfulness", label: "Faithfulness", value: "No claims to check", tone: "neutral", hint: problems.join("; ") || "The answer made no claims that needed a source." };
  }
  const tone: Tone = invalid || score < 0.5 ? "danger" : score < 0.8 || uncited || weak ? "warning" : "success";
  return {
    key: "faithfulness",
    label: "Faithfulness",
    value: problems.length === 0 ? "All claims cited" : `${formatPercent(score)} grounded`,
    tone,
    hint: problems.join("; ") || "Every sentence cites a source, and each source supports it.",
  };
}

export function latencyChip(usage: Usage | null, clientTotalMs: number | null): Chip | null {
  const server = usage?.latency_ms;
  const total = server?.total ?? clientTotalMs;
  if (total === null || total === undefined) return null;
  const parts = [
    server?.retrieval !== undefined ? `search ${formatDuration(server.retrieval)}` : "",
    server?.first_token !== undefined ? `first word ${formatDuration(server.first_token)}` : "",
    server?.generation !== undefined ? `writing ${formatDuration(server.generation)}` : "",
  ].filter(Boolean);
  return { key: "latency", label: "Time", value: formatDuration(total), tone: "neutral", hint: parts.join(" · ") || "Total time for this answer." };
}

export function costChip(usage: Usage | null): Chip | null {
  if (!usage) return null;
  const prompt = usage.agent_prompt_tokens ?? usage.prompt_tokens ?? 0;
  const completion = usage.agent_completion_tokens ?? usage.completion_tokens ?? 0;
  const tokens = `${prompt.toLocaleString("en-US")} in · ${completion.toLocaleString("en-US")} out${usage.cached_tokens ? ` · ${usage.cached_tokens.toLocaleString("en-US")} cached` : ""}`;
  const cost = usage.cost;
  if (!cost?.known || cost.total === undefined) {
    return { key: "cost", label: "Cost", value: "Unknown", tone: "neutral", hint: `No price is known for this model. ${tokens}` };
  }
  return { key: "cost", label: "Cost", value: formatMoney(cost.total, cost.currency), tone: "neutral", hint: `${tokens}${cost.model ? ` · ${cost.model}` : ""}` };
}

export function qualityChips(view: Pick<AnswerView, "confidence" | "grounding" | "usage" | "abstained" | "refused" | "clientMs">): Chip[] {
  if (view.refused) return [];
  return [
    confidenceChip(view.confidence),
    faithfulnessChip(view.grounding, { abstained: view.abstained }),
    latencyChip(view.usage, view.clientMs.total),
    costChip(view.usage),
  ].filter((c): c is Chip => c !== null);
}

// ---- 8.2: where a citation points ---------------------------------------------------------------

/** What the document viewer needs to open a document at the place an answer cited. */
export type ViewerTarget = {
  label: string;
  collectionId: string;
  documentId: string;
  title: string;
  page: number | null;
  headingPath: string[];
  charStart: number;
  charEnd: number;
  passages: { char_start: number; char_end: number }[];
  /** The start of the passage text when it is known (live answers carry it; saved ones do not). */
  snippet: string | null;
};

/** Join a citation with its source (the citation has the exact span, the source has the
 * collection and the text); null if the label names neither, or the document cannot be located. */
export function targetOf(label: string, view: Pick<AnswerView, "citations" | "sources">): ViewerTarget | null {
  const citation = view.citations.find((c) => c.label === label);
  const source = view.sources.find((s) => s.label === label);
  const base = citation ?? source;
  if (!base) return null;
  const collectionId = citation?.collection_id ?? source?.collection_id;
  if (!collectionId || !base.document_id) return null;
  const passages = (citation?.passages ?? source?.passages ?? []).map((p) => ({ char_start: p.char_start, char_end: p.char_end }));
  return {
    label,
    collectionId,
    documentId: base.document_id,
    title: base.title,
    page: base.page ?? null,
    headingPath: base.heading_path ?? [],
    charStart: base.char_start,
    charEnd: base.char_end,
    passages,
    snippet: source?.text ? source.text.trim() : null,
  };
}
