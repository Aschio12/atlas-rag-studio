/**
 * The agent builder's form (Phase 9.1) and what it turns into: the body that saves an agent, and
 * the request that tries the unsaved draft in the test chat. The second mirrors what the engine
 * does with a saved agent (`app/agents/profiles.py`), so testing matches using.
 */
export type Strategy = "simple" | "auto" | "agent";
export type SearchMode = "hybrid" | "dense" | "sparse";

export type AgentDraft = {
  name: string;
  description: string;
  persona: string;
  collectionIds: string[];
  /** null means every tool the workspace allows. */
  tools: string[] | null;
  /** "" means the server's default model. */
  model: string;
  strategy: Strategy;
  temperature: number;
  mode: SearchMode;
  topK: number;
  /** null means: rerank when the server can. */
  rerank: boolean | null;
  graph: boolean;
  suggestions: string[];
};

export const NEW_AGENT: AgentDraft = {
  name: "",
  description: "",
  persona: "",
  collectionIds: [],
  tools: null,
  model: "",
  strategy: "auto",
  temperature: 0.1,
  mode: "hybrid",
  topK: 8,
  rerank: null,
  graph: false,
  suggestions: [],
};

type SavedAgent = {
  name: string;
  description: string;
  persona: string;
  config: {
    collection_ids?: string[];
    tools?: string[] | null;
    model?: string | null;
    strategy?: Strategy;
    temperature?: number;
    retrieval?: { mode?: SearchMode; top_k?: number; rerank?: boolean | null; graph?: boolean };
    suggestions?: string[];
  };
};

export function draftFrom(agent: SavedAgent): AgentDraft {
  const c = agent.config;
  const r = c.retrieval ?? {};
  return {
    name: agent.name,
    description: agent.description,
    persona: agent.persona,
    collectionIds: c.collection_ids ?? [],
    tools: c.tools ?? null,
    model: c.model ?? "",
    strategy: c.strategy ?? "auto",
    temperature: c.temperature ?? 0.1,
    mode: r.mode ?? "hybrid",
    topK: r.top_k ?? 8,
    rerank: r.rerank ?? null,
    graph: r.graph ?? false,
    suggestions: c.suggestions ?? [],
  };
}

const suggestionsOf = (d: AgentDraft) => d.suggestions.map((s) => s.trim()).filter(Boolean).slice(0, 6);

export function bodyOf(d: AgentDraft) {
  return {
    name: d.name.trim(),
    description: d.description.trim(),
    persona: d.persona.trim(),
    config: {
      collection_ids: d.collectionIds,
      tools: d.tools,
      model: d.model || null,
      strategy: d.strategy,
      temperature: d.temperature,
      retrieval: { mode: d.mode, top_k: d.topK, rerank: d.rerank, graph: d.graph },
      suggestions: suggestionsOf(d),
    },
  };
}

export function testRequest(d: AgentDraft, question: string, history: { role: "user" | "assistant"; content: string }[], hasReranker: boolean) {
  return {
    question,
    stream: true,
    history: history.slice(-20),
    strategy: d.strategy,
    temperature: d.temperature,
    ...(d.persona.trim() ? { persona: d.persona.trim() } : {}),
    ...(d.model ? { model: d.model } : {}),
    ...(d.collectionIds.length ? { collection_ids: d.collectionIds } : {}),
    agent: { tools: d.tools },
    retrieval: {
      mode: d.mode,
      top_k: d.topK,
      rerank: { enabled: d.rerank ?? hasReranker },
      graph: { enabled: d.graph },
      context: { pool: Math.max(12, d.topK) },
    },
  };
}

export function draftErrors(d: AgentDraft): { name?: string; persona?: string } {
  const errors: { name?: string; persona?: string } = {};
  if (!d.name.trim()) errors.name = "Give the agent a name.";
  else if (d.name.trim().length > 120) errors.name = "Use 120 characters or fewer.";
  if (d.persona.length > 2000) errors.persona = "Use 2,000 characters or fewer.";
  return errors;
}

export const sameDraft = (a: AgentDraft, b: AgentDraft) => JSON.stringify(bodyOf(a)) === JSON.stringify(bodyOf(b));
