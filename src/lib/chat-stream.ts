/**
 * What an answer's event stream says, folded into one state (Phase 8.1). The engine sends, in
 * order: `retrieval` (what was found), `step` (agent only, as each step finishes), `token` (text),
 * `citation` (a marker the text has just made valid), then `done` with everything final, or
 * `error`. The reducer is pure so the order can be tested without a network.
 */

export type Passage = { chunk_id: string; char_start: number; char_end: number };

export type SourceInfo = {
  label: string;
  title: string;
  page: number | null;
  heading_path: string[];
  document_id: string;
  collection_id: string;
  char_start: number;
  char_end: number;
  chunk_ids: string[];
  passages: Passage[];
  score: number;
  tokens: number;
  kind?: string;
  url?: string | null;
  text?: string;
  flagged?: boolean;
};

export type CitationInfo = {
  label: string;
  document_id: string;
  collection_id?: string;
  title: string;
  page: number | null;
  heading_path: string[];
  char_start: number;
  char_end: number;
  chunk_ids?: string[];
  passages: Passage[];
  mentions?: number;
  support?: number | null;
  supported?: boolean | null;
};

export type Confidence = {
  score: number;
  level: "high" | "medium" | "low" | string;
  signals?: Record<string, number>;
  reasons?: string[];
};

export type Grounding = {
  coverage?: number;
  supported_share?: number | null;
  score?: number | null;
  uncited?: string[];
  invalid?: string[];
  weak?: string[];
  claims?: { text: string; labels: string[]; support: Record<string, number | null> }[];
};

export type Cost = { currency?: string; known?: boolean; input?: number; output?: number; total?: number; model?: string };

export type Usage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  cached_tokens?: number;
  cost?: Cost;
  stages_ms?: Record<string, number>;
  latency_ms?: { retrieval?: number; generation?: number; first_token?: number; total?: number };
  agent_llm_calls?: number;
  agent_tool_calls?: number;
  agent_prompt_tokens?: number;
  agent_completion_tokens?: number;
};

export type StepInfo = {
  seq: number;
  kind: string;
  summary: string;
  tool?: string | null;
  input?: Record<string, unknown>;
  result_size?: number;
  latency_ms?: number;
  tokens?: Record<string, number>;
  data?: Record<string, unknown>;
};

export type RetrievalHit = {
  chunk_id: string;
  document_id: string;
  title: string;
  page: number | null;
  rank: number;
  score: number;
  scores?: Record<string, number>;
};

export type TraceStage = { name: string; took_ms: number; details: Record<string, unknown> };
export type RetrievalTrace = {
  schema_version?: number;
  kind?: string;
  query: string;
  options?: Record<string, unknown>;
  total_ms?: number;
  stages?: TraceStage[];
  chunks?: Record<string, { title?: string; page?: number | null; heading_path?: string[]; preview?: string }>;
  retrievals?: RetrievalTrace[];
};

export type Retrieval = {
  hits: RetrievalHit[];
  sources: SourceInfo[];
  confidence?: Confidence | null;
  inferred_filters?: string[];
  guardrails?: Record<string, unknown> | null;
  warnings?: string[];
};

export type Done = {
  answer: string;
  abstained?: boolean;
  refused?: boolean;
  reason?: string | null;
  citations?: CitationInfo[];
  grounding?: Grounding | null;
  confidence?: Confidence | null;
  sources?: SourceInfo[];
  related?: string[];
  inferred_filters?: string[];
  usage?: Usage | null;
  retrieval_trace?: RetrievalTrace | null;
  warnings?: string[];
  guardrails?: Record<string, unknown> | null;
  model?: string | null;
  agent?: Record<string, unknown> | null;
  verification?: Record<string, unknown> | null;
  run_id?: string | null;
  conversation_id?: string;
  user_message_id?: string;
  message_id?: string;
};

export type TurnStatus = "waiting" | "streaming" | "done" | "error" | "stopped";

export type Turn = {
  /** The question this answers. */
  question: string;
  status: TurnStatus;
  text: string;
  retrieval: Retrieval | null;
  /** Markers the text has made valid so far; the final list is on `done`. */
  citations: CitationInfo[];
  steps: StepInfo[];
  done: Done | null;
  error: { message: string; code?: string } | null;
  startedAt: number;
  firstTokenAt: number | null;
  finishedAt: number | null;
};

export function newTurn(question: string, now: number = Date.now()): Turn {
  return {
    question,
    status: "waiting",
    text: "",
    retrieval: null,
    citations: [],
    steps: [],
    done: null,
    error: null,
    startedAt: now,
    firstTokenAt: null,
    finishedAt: null,
  };
}

type Data = Record<string, unknown>;

export function applyEvent(turn: Turn, name: string, data: Data, now: number = Date.now()): Turn {
  if (turn.status === "done" || turn.status === "error" || turn.status === "stopped") return turn;
  switch (name) {
    case "retrieval":
      return { ...turn, retrieval: data as unknown as Retrieval };
    case "step": {
      const step = data as unknown as StepInfo;
      // a step can be re-sent with more detail: keep one entry per sequence number
      const steps = [...turn.steps.filter((s) => s.seq !== step.seq), step].sort((a, b) => a.seq - b.seq);
      return { ...turn, steps };
    }
    case "token": {
      const piece = typeof data.text === "string" ? data.text : typeof data.delta === "string" ? data.delta : "";
      if (!piece) return turn;
      return { ...turn, status: "streaming", text: turn.text + piece, firstTokenAt: turn.firstTokenAt ?? now };
    }
    case "citation": {
      const citation = data as unknown as CitationInfo;
      if (turn.citations.some((c) => c.label === citation.label)) return turn;
      return { ...turn, citations: [...turn.citations, citation] };
    }
    case "done": {
      const done = data as unknown as Done;
      return {
        ...turn,
        status: "done",
        // the final text is the checked one: it can differ from the streamed text (a refusal, an
        // abstention, or a regenerated answer)
        text: typeof done.answer === "string" ? done.answer : turn.text,
        done,
        citations: done.citations ?? turn.citations,
        retrieval: turn.retrieval ?? (done.sources ? { hits: [], sources: done.sources } : null),
        finishedAt: now,
      };
    }
    case "error":
      return {
        ...turn,
        status: "error",
        error: { message: typeof data.message === "string" ? data.message : "The answer failed", code: typeof data.code === "string" ? data.code : undefined },
        finishedAt: now,
      };
    default:
      return turn;
  }
}

export function stopTurn(turn: Turn, now: number = Date.now()): Turn {
  return turn.status === "waiting" || turn.status === "streaming" ? { ...turn, status: "stopped", finishedAt: now } : turn;
}

export function failTurn(turn: Turn, message: string, code?: string, now: number = Date.now()): Turn {
  return turn.status === "waiting" || turn.status === "streaming"
    ? { ...turn, status: "error", error: { message, code }, finishedAt: now }
    : turn;
}

/** The sources an answer used, in the order it first cited them. */
export function citedSources(turn: Pick<Turn, "text" | "retrieval" | "done">, cited: (text: string) => string[]): SourceInfo[] {
  const sources = turn.done?.sources ?? turn.retrieval?.sources ?? [];
  const labels = cited(turn.text);
  return labels.map((l) => sources.find((s) => s.label === l)).filter((s): s is SourceInfo => !!s);
}

/** How long the first words took, and the whole answer, in milliseconds (client side). */
export function elapsed(turn: Turn): { firstToken: number | null; total: number | null } {
  return {
    firstToken: turn.firstTokenAt === null ? null : turn.firstTokenAt - turn.startedAt,
    total: turn.finishedAt === null ? null : turn.finishedAt - turn.startedAt,
  };
}
