/**
 * The visual team builder (Phase 9.3). A team is always a researcher, an optional critic and a
 * writer; the engine stores it as YAML, which is written here. Every piece of text goes out as a
 * JSON string, which YAML reads as a double-quoted scalar, so nothing typed can change the shape.
 */
export type RoleKind = "researcher" | "critic" | "writer";

export type TeamDraft = {
  name: string;
  description: string;
  maxRounds: number;
  researcher: { name: string; instructions: string; tools: string[] | null; maxSteps: number };
  critic: { name: string; instructions: string } | null;
  writer: { name: string; instructions: string };
};

export const NEW_TEAM: TeamDraft = {
  name: "",
  description: "",
  maxRounds: 2,
  researcher: { name: "Researcher", instructions: "Find the passages that answer the task. Search for each part of it separately.", tools: null, maxSteps: 4 },
  critic: { name: "Critic", instructions: "Be strict. Ask for another search if a part of the task has no evidence." },
  writer: { name: "Writer", instructions: "Write a structured report with a short summary and headed sections." },
};

const q = (text: string) => JSON.stringify(text);

export function toYaml(d: TeamDraft): string {
  const lines = [`name: ${q(d.name.trim())}`, `description: ${q(d.description.trim())}`, `max_rounds: ${d.maxRounds}`, "roles:"];
  const role = (kind: RoleKind, name: string, instructions: string) => {
    lines.push(`  - name: ${q(name.trim())}`, `    kind: ${kind}`);
    if (instructions.trim()) lines.push(`    instructions: ${q(instructions.trim())}`);
  };
  role("researcher", d.researcher.name, d.researcher.instructions);
  if (d.researcher.tools) lines.push(`    tools: [${d.researcher.tools.map(q).join(", ")}]`);
  lines.push(`    max_steps: ${d.researcher.maxSteps}`);
  if (d.critic) role("critic", d.critic.name, d.critic.instructions);
  role("writer", d.writer.name, d.writer.instructions);
  return `${lines.join("\n")}\n`;
}

type ParsedRole = { name: string; kind: string; instructions?: string; tools?: string[] | null; max_steps?: number };

/** From the engine's parsed `config` of a saved team. */
export function teamFrom(config: Record<string, unknown>): TeamDraft {
  const roles = (config.roles ?? []) as ParsedRole[];
  const of = (kind: RoleKind) => roles.find((r) => r.kind === kind);
  const researcher = of("researcher");
  const critic = of("critic");
  const writer = of("writer");
  return {
    name: String(config.name ?? ""),
    description: String(config.description ?? ""),
    maxRounds: Number(config.max_rounds ?? 2),
    researcher: { name: researcher?.name ?? "Researcher", instructions: researcher?.instructions ?? "", tools: researcher?.tools ?? null, maxSteps: researcher?.max_steps ?? 4 },
    critic: critic ? { name: critic.name, instructions: critic.instructions ?? "" } : null,
    writer: { name: writer?.name ?? "Writer", instructions: writer?.instructions ?? "" },
  };
}

export function teamErrors(d: TeamDraft): string[] {
  const errors: string[] = [];
  if (!d.name.trim()) errors.push("Give the team a name.");
  if (d.researcher.tools?.length === 0) errors.push("Give the researcher at least one tool.");
  const names = [d.researcher.name, d.critic?.name, d.writer.name].filter((n): n is string => n !== undefined).map((n) => n.trim().toLowerCase());
  if (names.some((n) => !n)) errors.push("Every role needs a name.");
  else if (new Set(names).size !== names.length) errors.push("Role names must be different.");
  return errors;
}
