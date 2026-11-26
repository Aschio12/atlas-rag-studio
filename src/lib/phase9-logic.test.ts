import { describe, expect, it } from "vitest";
import { bodyOf, draftErrors, draftFrom, NEW_AGENT, sameDraft, testRequest } from "./agent-draft";
import { describeSchedule, fromCron, toCron } from "./cron";
import { NEW_TEAM, teamErrors, teamFrom, toYaml } from "./team-config";

describe("agent draft", () => {
  it("survives a save and a reload", () => {
    const draft = { ...NEW_AGENT, name: " Helper ", persona: "Be brief.", collectionIds: ["c1"], model: "m2", topK: 5, suggestions: ["a", "  "] };
    const body = bodyOf(draft);
    expect(body).toMatchObject({ name: "Helper", config: { collection_ids: ["c1"], model: "m2", suggestions: ["a"] } });
    expect(sameDraft(draftFrom(body), draft)).toBe(true);
    expect(draftErrors(NEW_AGENT).name).toBeDefined();
  });

  it("tests an unsaved draft the way the engine would run it", () => {
    expect(testRequest({ ...NEW_AGENT, topK: 15 }, "q", [], true)).toMatchObject({
      question: "q",
      stream: true,
      retrieval: { top_k: 15, rerank: { enabled: true }, context: { pool: 15 } },
    });
    expect(testRequest(NEW_AGENT, "q", [], false)).not.toHaveProperty("collection_ids");
    expect(testRequest(NEW_AGENT, "q", [], false)).not.toHaveProperty("persona");
  });
});

describe("team yaml", () => {
  it("quotes what people type so it cannot change the structure", () => {
    const yaml = toYaml({ ...NEW_TEAM, name: 'Evil": x\nroles: []' });
    expect(yaml.split("\n")[0]).toBe('name: "Evil\\": x\\nroles: []"');
    expect(yaml).toContain("kind: critic");
    expect(toYaml({ ...NEW_TEAM, critic: null })).not.toContain("kind: critic");
  });

  it("reads a saved team back and checks names", () => {
    const team = teamFrom({ name: "t", max_rounds: 3, roles: [{ name: "R", kind: "researcher", tools: ["calculator"] }, { name: "W", kind: "writer" }] });
    expect(team).toMatchObject({ maxRounds: 3, critic: null, researcher: { tools: ["calculator"] } });
    expect(teamErrors(team)).toEqual([]);
    expect(teamErrors({ ...team, writer: { name: "r", instructions: "" } })).toHaveLength(1);
    expect(teamErrors({ ...team, researcher: { ...team.researcher, tools: [] } })).toEqual(["Give the researcher at least one tool."]);
  });
});

describe("friendly schedules", () => {
  it("goes to cron and back", () => {
    for (const cron of ["0 * * * *", "0 */6 * * *", "30 8 * * *", "0 9 * * 1-5", "15 17 * * 5", "*/10 2-4 1 * *"]) {
      expect(toCron(fromCron(cron))).toBe(cron);
    }
    expect(describeSchedule("0 9 * * 1-5")).toBe("Weekdays at 09:00 (UTC)");
    expect(fromCron("99 99 * * *").kind).toBe("custom");
  });
});
