import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AutomationsTab } from "@/components/automations/automations-tab";
import { MemoryPage } from "@/components/memory/memory-page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { iso, json, mockApi, renderWithQuery, workspace, WS } from "@/test/api-mock";
import { RunTranscript } from "@/components/teams/run-transcript";
import { AgentBuilder } from "./agent-builder";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const agent = { id: "a1", name: "Digest", description: "", persona: "", template: null, created_at: iso(), updated_at: iso(), config: { collection_ids: [], tools: null, model: null, strategy: "auto", temperature: 0.1, retrieval: { mode: "hybrid", top_k: 8, rerank: null, graph: false }, suggestions: [] } };
const base = {
  "GET /v1/workspaces": () => ({ items: [workspace()], total: 1 }),
  "GET /v1/workspaces/:ws/agents": () => [agent],
  "GET /v1/workspaces/:ws/agent-options": () => ({ models: ["fake-llm"], tools: [{ name: "calculator", description: "adds" }], reranker: false }),
  "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }),
  "GET /v1/workspaces/:ws/sources": () => [],
  "GET /v1/workspaces/:ws/automations/options": () => ({ email_enabled: false, min_interval_s: 300 }),
};

describe("agent builder", () => {
  it("asks for a name, then saves the form", async () => {
    const api = mockApi({ ...base, "POST /v1/workspaces/:ws/agents": () => json({ ...agent, name: "Helper" }, 201) });
    renderWithQuery(<TooltipProvider><AgentBuilder workspaceId={WS} agentId={null} /></TooltipProvider>);
    await userEvent.click(await screen.findByRole("button", { name: "Create agent" }));
    expect(screen.getByText("Give the agent a name.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Helper");
    await userEvent.click(screen.getByRole("button", { name: "Create agent" }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/agents`)).toHaveLength(1));
    expect(api.called("POST", `/v1/workspaces/${WS}/agents`)[0]!.body).toMatchObject({ name: "Helper", config: { strategy: "auto", model: null } });
    expect(screen.getByRole("region", { name: "Test chat" })).toBeInTheDocument();
  });
});

describe("automations", () => {
  const made = { id: "au1", name: "Morning", enabled: true, trigger: { type: "schedule", cron: "0 8 * * 1-5", timezone: "UTC" }, action: { type: "run_agent", agent_id: "a1", prompt: "x" }, next_run_at: iso(3_600_000), last_run_at: null, last_status: null, created_at: iso() };

  it("describes each one in words and runs it on request", async () => {
    const api = mockApi({ ...base, "GET /v1/workspaces/:ws/automations": () => [made], "POST /v1/workspaces/:ws/automations/au1/run": () => json({ run_id: "r1" }, 202) });
    renderWithQuery(<AutomationsTab workspaceId={WS} />);
    expect(await screen.findByText("Weekdays at 08:00 (UTC). Ask Digest.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Run Morning now" }));
    await waitFor(() => expect(api.called("POST", /au1\/run$/)).toHaveLength(1));
  });

  it("shows a webhook secret once, after creating", async () => {
    mockApi({ ...base, "GET /v1/workspaces/:ws/automations": () => [], "POST /v1/workspaces/:ws/automations": () => json({ ...made, trigger: { type: "webhook" }, token: "s3cret-token" }, 201) });
    renderWithQuery(<AutomationsTab workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: /New automation/ }));
    const form = await screen.findByRole("dialog", { name: "New automation" });
    await userEvent.type(await within(form).findByLabelText("Name"), "Hook");
    await userEvent.selectOptions(within(form).getByLabelText("Trigger"), "webhook");
    await userEvent.type(within(form).getByLabelText("Question for the agent"), "Summarise");
    await userEvent.click(within(form).getByRole("button", { name: "Create automation" }));
    const secret = await screen.findByRole("dialog", { name: "Your webhook secret" });
    expect(within(secret).getAllByText(/s3cret-token/).length).toBeGreaterThan(0);
  });

  it("is read only for someone who is not an admin", async () => {
    mockApi({ ...base, "GET /v1/workspaces": () => ({ items: [workspace({ role: "member" })], total: 1 }), "GET /v1/workspaces/:ws/automations": () => [made] });
    renderWithQuery(<AutomationsTab workspaceId={WS} />);
    expect(await screen.findByText(/Only workspace admins/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /New automation|Run Morning now/ })).toBeNull();
  });
});

describe("memory", () => {
  it("lists facts, switches one off and adds another", async () => {
    const fact = { id: "f1", text: "Answer in British English.", enabled: true, created_by: null, created_at: iso(), updated_at: iso() };
    const api = mockApi({ ...base, "GET /v1/workspaces/:ws/memory": () => [fact], "PATCH /v1/workspaces/:ws/memory/f1": () => json({ ...fact, enabled: false }), "POST /v1/workspaces/:ws/memory": () => json(fact, 201) });
    renderWithQuery(<MemoryPage workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("switch", { name: /Use: Answer in British/ }));
    await waitFor(() => expect(api.called("PATCH", /memory\/f1$/)[0]!.body).toEqual({ enabled: false }));
    await userEvent.type(await screen.findByLabelText("A new fact"), "Fiscal year starts in April.{Enter}");
    await waitFor(() => expect(api.called("POST", /memory$/)[0]!.body).toEqual({ text: "Fiscal year starts in April." }));
  });
});

describe("team transcript", () => {
  it("shows what each role said, the steps and the report, from the engine's result shape", async () => {
    const finished = {
      id: "r1", kind: "team", question: "Report on refunds", status: "done", progress: 100, route: "team", error: null, usage: {}, options: {},
      created_at: iso(-9000), started_at: iso(-9000), finished_at: iso(),
      steps: [{ seq: 1, kind: "research", summary: "The Researcher used search_collection: 1 new source(s)", tool: "search_collection", input: {}, result_size: 1, latency_ms: 20, tokens: {}, data: {}, created_at: iso() }],
      result: { answer: "Refunds take 30 days.", citations: [], sources: [], team: { name: "report-team", roles: ["Researcher", "Writer"], rounds: 1, scratchpad: [{ role: "Researcher", text: "Found the refund rules." }] } },
    };
    mockApi({ ...base, "GET /v1/workspaces/:ws/runs/r1": () => finished });
    renderWithQuery(<TooltipProvider><RunTranscript workspaceId={WS} runId="r1" /></TooltipProvider>);
    expect(await screen.findByText("Found the refund rules.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Transcript" })).toBeInTheDocument();
    expect(screen.getByText("Refunds take 30 days.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancel/ })).toBeNull();
  });
});
