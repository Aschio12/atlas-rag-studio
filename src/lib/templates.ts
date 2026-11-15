/**
 * Starter presets for a new project. Each one fills in the settings that suit a kind of document
 * (how to cut it into passages, whether to build a knowledge graph), so a newcomer does not have
 * to know what "parent-child chunking" is to get a good result.
 */
export type Strategy = "recursive" | "fixed" | "semantic" | "parent_child" | "contextual";

export type ProjectTemplate = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  strategy: Strategy;
  /** Matches the engine's chunking config; every value is within its limits. */
  chunking: Record<string, number>;
  graph: boolean;
};

export const STRATEGY_LABEL: Record<Strategy, string> = {
  recursive: "Recursive",
  fixed: "Fixed size",
  semantic: "Semantic",
  parent_child: "Parent and child",
  contextual: "Contextual",
};

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: "support",
    name: "Support knowledge base",
    description: "Help-centre articles and FAQs. Short passages that answer one question each.",
    tags: ["support", "faq", "help", "articles"],
    strategy: "recursive",
    chunking: { target_tokens: 300, overlap_tokens: 40, max_tokens: 600 },
    graph: false,
  },
  {
    id: "contracts",
    name: "Contracts and policies",
    description: "Long legal or policy documents. Finds the clause, then shows the section around it. Builds a graph of the parties and terms.",
    tags: ["legal", "contracts", "policies", "compliance"],
    strategy: "parent_child",
    chunking: { target_tokens: 200, overlap_tokens: 20, max_tokens: 400, parent_tokens: 1200, child_tokens: 200 },
    graph: true,
  },
  {
    id: "docs",
    name: "Product documentation",
    description: "Technical docs with headings, code and tables. Keeps sections together.",
    tags: ["docs", "technical", "api", "manuals", "developer"],
    strategy: "recursive",
    chunking: { target_tokens: 500, overlap_tokens: 60, max_tokens: 900 },
    graph: false,
  },
  {
    id: "meetings",
    name: "Meeting notes",
    description: "Short, loosely structured notes. Splits where the topic changes.",
    tags: ["meetings", "notes", "minutes", "journal"],
    strategy: "semantic",
    chunking: { target_tokens: 250, overlap_tokens: 0, max_tokens: 500 },
    graph: false,
  },
  {
    id: "research",
    name: "Research papers",
    description: "Dense, long reading. Large context around each match, plus a graph of how concepts connect.",
    tags: ["research", "papers", "science", "reports", "academic"],
    strategy: "parent_child",
    chunking: { target_tokens: 250, overlap_tokens: 30, max_tokens: 500, parent_tokens: 1600, child_tokens: 250 },
    graph: true,
  },
  {
    id: "tables",
    name: "Spreadsheets and tables",
    description: "CSV files. The agent can answer counting and summing questions about them with SQL.",
    tags: ["csv", "spreadsheet", "data", "tables", "sales", "finance"],
    strategy: "fixed",
    chunking: { target_tokens: 400, overlap_tokens: 0, max_tokens: 800 },
    graph: false,
  },
];

/** Templates matching every word of the query in the name, description or tags. Empty query: all. */
export function searchTemplates(query: string, templates: ProjectTemplate[] = TEMPLATES): ProjectTemplate[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return templates;
  return templates.filter((t) => {
    const haystack = `${t.name} ${t.description} ${t.tags.join(" ")}`.toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
