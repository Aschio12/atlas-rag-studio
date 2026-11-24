import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { fromTurn } from "@/lib/answer-view";
import { applyEvent, newTurn, type RetrievalTrace } from "@/lib/chat-stream";
import { json, mockApi, problem, renderWithQuery, WS } from "@/test/api-mock";
import { RetrievalInspector } from "./inspector";

const TRACE: RetrievalTrace = {
  query: "How long do refunds take?",
  options: { mode: "hybrid", top_k: 5, rerank: { enabled: true }, fusion: { method: "rrf" }, transforms: {}, graph: { enabled: false } },
  total_ms: 180,
  chunks: { a: { title: "billing", page: 2, preview: "Refunds are issued within 14 days" }, b: { title: "plans", page: null, preview: "Pro plan" } },
  stages: [
    { name: "scope", took_ms: 1, details: { collections: [{ id: "col1", name: "Handbook", model: "m" }] } },
    { name: "dense_search", took_ms: 30, details: { points_found: 2 } },
    { name: "resolve", took_ms: 5, details: { channels: { dense: { kept: 2, top: [{ chunk_id: "a", rank: 1, score: 0.8 }, { chunk_id: "b", rank: 2, score: 0.4 }] } } } },
    { name: "result", took_ms: 0, details: { returned: 2, hits: [{ chunk_id: "a", rank: 1, score: 0.8 }, { chunk_id: "b", rank: 2, score: 0.4 }] } },
  ],
};

function liveView(trace: RetrievalTrace | null) {
  const turn = applyEvent(newTurn("q"), "done", { answer: "a", message_id: "m1", conversation_id: "c1", retrieval_trace: trace, sources: [{ label: "S1" }] });
  return fromTurn(turn);
}

describe("RetrievalInspector", () => {
  it("shows the funnel of a live answer, with score bars scaled per stage", async () => {
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(TRACE)} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Retrieval inspector" });
    expect(within(dialog).getByText("How long do refunds take?")).toBeInTheDocument();
    expect(within(dialog).getByText(/Handbook/)).toBeInTheDocument();
    const funnel = within(dialog).getByRole("region", { name: "Retrieval funnel" });
    expect(within(funnel).getAllByRole("button").map((b) => b.textContent)).toEqual(["Dense (meaning)230 ms", "Kept for the answer2"]);
    // the last stage is open first; its bars are against its own best score
    const meters = within(funnel).getAllByRole("meter");
    expect(meters[0]).toHaveAttribute("aria-valuenow", "1");
    expect(meters[1]).toHaveAttribute("aria-valuenow", "0.5");
    await userEvent.click(within(funnel).getByRole("button", { name: /Dense/ }));
    expect(within(funnel).getByText("0.800")).toBeInTheDocument();
  });

  it("fetches the trace of a saved answer only when asked to inspect it", async () => {
    const mock = mockApi({
      "GET /v1/workspaces/:ws/conversations/c1": (call) => json({ id: "c1", title: "t", messages: [{ id: "m1", role: "assistant", content: "x", retrieval_trace: call.query.get("include_trace") === "true" ? TRACE : null }] }),
    });
    const view = { ...liveView(null), trace: null };
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={view} onClose={() => {}} />);
    expect(await screen.findByText("How long do refunds take?")).toBeInTheDocument();
    expect(mock.calls[0]!.query.get("include_trace")).toBe("true");
  });

  it("says plainly when an answer has no trace", async () => {
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId={null} view={{ ...liveView(null), id: null }} onClose={() => {}} />);
    expect(await screen.findByText("There is no trace for this answer.")).toBeInTheDocument();
  });

  it("shows why a saved trace could not be loaded, and tries again", async () => {
    let calls = 0;
    mockApi({
      "GET /v1/workspaces/:ws/conversations/c1": () => (++calls === 1 ? problem(404, "That conversation is gone") : json({ id: "c1", title: "t", messages: [{ id: "m1", role: "assistant", content: "x", retrieval_trace: TRACE }] })),
    });
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={{ ...liveView(null), trace: null }} onClose={() => {}} />);
    expect(await screen.findByText("That conversation is gone")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /try again|retry/i }));
    expect(await screen.findByText("How long do refunds take?")).toBeInTheDocument();
  });

  it("lets the reader pick among an agent's searches", async () => {
    const agent: RetrievalTrace = { query: "", kind: "agent", chunks: TRACE.chunks, retrievals: [{ ...TRACE, query: "refund window" }, { ...TRACE, query: "shipping time" }] };
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(agent)} onClose={() => {}} />);
    await screen.findByRole("dialog");
    expect(screen.getAllByText("refund window").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /Search 2: shipping time/ }));
    expect(screen.getAllByText("shipping time").length).toBeGreaterThan(0);
  });
});

describe("trying other settings", () => {
  const RERUN = `POST /v1/workspaces/:ws/search`;
  const newTrace: RetrievalTrace = { ...TRACE, stages: [...TRACE.stages!.slice(0, 3), { name: "result", took_ms: 0, details: { returned: 2, hits: [{ chunk_id: "b", rank: 1, score: 0.9 }, { chunk_id: "a", rank: 2, score: 0.2 }] } }] };

  it("runs the search again with the toggles laid over the original settings, unsaved", async () => {
    const mock = mockApi({ [RERUN]: () => json({ query: "q", mode: "dense", hits: [], trace: newTrace, warnings: [] }) });
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(TRACE)} onClose={() => {}} />);
    const panel = await screen.findByRole("region", { name: "Try other settings" });
    await userEvent.click(within(panel).getByRole("checkbox", { name: /Rerank/ })); // it was on
    await userEvent.selectOptions(within(panel).getByLabelText("Search by"), "dense");
    await userEvent.click(within(panel).getByRole("button", { name: "Run again with these settings" }));
    await waitFor(() => expect(mock.called("POST", `/v1/workspaces/${WS}/search`)).toHaveLength(1));
    expect(mock.calls[0]!.body).toMatchObject({
      query: "How long do refunds take?", collection_ids: ["col1"], mode: "dense", top_k: 5, record: false,
      rerank: { enabled: false }, fusion: { method: "rrf" },
    });
  });

  it("compares the new order with the original", async () => {
    mockApi({ [RERUN]: () => json({ query: "q", mode: "hybrid", hits: [], trace: newTrace, warnings: [] }) });
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(TRACE)} onClose={() => {}} />);
    const panel = await screen.findByRole("region", { name: "Try other settings" });
    await userEvent.click(within(panel).getByRole("button", { name: "Run again" }));
    const table = await within(panel).findByRole("table");
    const rows = within(table).getAllByRole("row").slice(1).map((r) => r.textContent);
    expect(rows[0]).toContain("plans");
    expect(rows[0]).toContain("#2#1");
    expect(rows[0]).toContain("Up");
    expect(rows[1]).toContain("billing, p. 2");
    expect(rows[1]).toContain("Down");
    expect(within(panel).getByRole("region", { name: "New retrieval funnel" })).toBeInTheDocument();
  });

  it("says when nothing changed, and can reset the toggles", async () => {
    mockApi({ [RERUN]: () => json({ query: "q", mode: "hybrid", hits: [], trace: TRACE, warnings: [] }) });
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(TRACE)} onClose={() => {}} />);
    const panel = await screen.findByRole("region", { name: "Try other settings" });
    await userEvent.click(within(panel).getByRole("checkbox", { name: /Knowledge graph/ }));
    await userEvent.click(within(panel).getByRole("button", { name: "Reset" }));
    expect(within(panel).getByRole("checkbox", { name: /Knowledge graph/ })).not.toBeChecked();
    await userEvent.click(within(panel).getByRole("button", { name: "Run again" }));
    expect(await within(panel).findByText("The same passages, in the same order.")).toBeInTheDocument();
  });

  it("shows the engine's reason when the search fails", async () => {
    mockApi({ [RERUN]: () => problem(400, "Reranking was requested but RERANK_PROVIDER is not set") });
    renderWithQuery(<RetrievalInspector workspaceId={WS} conversationId="c1" view={liveView(TRACE)} onClose={() => {}} />);
    const panel = await screen.findByRole("region", { name: "Try other settings" });
    await userEvent.click(within(panel).getByRole("button", { name: "Run again" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("RERANK_PROVIDER");
  });
});
