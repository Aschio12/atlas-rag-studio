import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { collection, iso, json, mockApi, problem, renderWithQuery, WS } from "@/test/api-mock";
import { ChatPage } from "./chat-page";

const nav = vi.hoisted(() => ({ search: "", listeners: new Set<() => void>(), replace: vi.fn() }));
vi.mock("next/navigation", async () => {
  const React = await import("react");
  const subscribe = (l: () => void) => (nav.listeners.add(l), () => void nav.listeners.delete(l));
  return {
    useRouter: () => ({
      replace: (url: string) => {
        nav.replace(url);
        nav.search = url.split("?")[1] ?? "";
        nav.listeners.forEach((l) => l());
      },
      push: vi.fn(),
    }),
    usePathname: () => `/w/${WS}/chat`,
    useSearchParams: () => new URLSearchParams(React.useSyncExternalStore(subscribe, () => nav.search, () => nav.search)),
  };
});

const CID = "c1";
const COL = "33333333-3333-4333-8333-333333333333";
const sse = (events: [string, unknown][]) => events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join("");
const stream = (text: string) => {
  const enc = new TextEncoder();
  return new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(text)); c.close(); } }), { headers: { "content-type": "text/event-stream" } });
};

const SOURCE = { label: "S1", title: "Refund policy", page: 2, heading_path: ["Refunds"], document_id: "doc1", collection_id: COL, char_start: 10, char_end: 60, chunk_ids: ["k1"], passages: [{ chunk_id: "k1", char_start: 12, char_end: 50 }], score: 0.9, tokens: 40, text: "Refunds are issued within 14 days." };
const CITATION = { label: "S1", document_id: "doc1", collection_id: COL, title: "Refund policy", page: 2, heading_path: ["Refunds"], char_start: 10, char_end: 60, passages: [{ chunk_id: "k1", char_start: 12, char_end: 50 }] };
const DONE = {
  answer: "Refunds take 14 days [S1].", abstained: false, citations: [CITATION], sources: [SOURCE],
  grounding: { coverage: 1, supported_share: 1, score: 1, uncited: [], invalid: [], weak: [], claims: [] },
  confidence: { score: 0.85, level: "high", reasons: [] },
  usage: { prompt_tokens: 100, completion_tokens: 20, cost: { known: true, total: 0.002, currency: "USD" }, latency_ms: { total: 1200 } },
  related: ["What about shipping?"], conversation_id: CID, user_message_id: "u1", message_id: "m1", retrieval_trace: null,
};
const ANSWER_EVENTS: [string, unknown][] = [
  ["retrieval", { hits: [], sources: [SOURCE], confidence: DONE.confidence }],
  ["token", { text: "Refunds take " }],
  ["token", { text: "14 days [S1]." }],
  ["citation", CITATION],
  ["done", DONE],
];

/** Send these events and then keep the stream open, as a real answer does while it is being written. */
function holdStreamOpen(events: [string, unknown][]) {
  const wrapped = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith("/messages")) return wrapped(input, init);
    const enc = new TextEncoder();
    return Promise.resolve(
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(enc.encode(sse(events)));
            init?.signal?.addEventListener("abort", () => c.error(new DOMException("Aborted", "AbortError")));
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      ),
    );
  });
}

const saved = {
  id: CID, title: "Refund question", created_at: iso(-5000), updated_at: iso(-1000), message_count: 2, summary: "", summarized_count: 0,
  messages: [
    { id: "u1", role: "user", content: "How long do refunds take?", citations: [], metadata: null, usage: null, feedback: null, created_at: iso(-4000), retrieval_trace: null },
    { id: "m1", role: "assistant", content: "Refunds take 14 days [S1].", citations: [CITATION], feedback: null, created_at: iso(-3000), retrieval_trace: null, usage: DONE.usage,
      metadata: { abstained: false, confidence: DONE.confidence, grounding: DONE.grounding, related: ["What about shipping?"], sources: [{ ...SOURCE, text: undefined }] } },
  ],
};

function routes(over: Record<string, () => unknown> = {}, opts: { conversation?: boolean } = {}) {
  return {
    "GET /v1/workspaces/:ws/collections": () => ({ items: [collection()], total: 1 }),
    "GET /v1/workspaces/:ws/conversations": () => (opts.conversation ? [{ id: CID, title: "Refund question", message_count: 2, created_at: iso(-5000), updated_at: iso(-1000) }] : []),
    [`GET /v1/workspaces/:ws/conversations/${CID}`]: () => saved,
    ...over,
  };
}

const page = () => renderWithQuery(<TooltipProvider><ChatPage workspaceId={WS} /></TooltipProvider>);

beforeEach(() => {
  nav.search = "";
  nav.replace.mockClear();
});

describe("ChatPage", () => {
  it("asks for a document first when the workspace has none", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }) }));
    page();
    expect(await screen.findByText("Add a document to start asking")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to projects" })).toHaveAttribute("href", `/w/${WS}/projects`);
    expect(screen.getByRole("textbox", { name: "Ask a question" })).toBeDisabled();
  });

  it("offers starter questions, and a click sends one and streams the answer with its citation", async () => {
    const mock = mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`POST /v1/workspaces/:ws/conversations/${CID}/messages`]: () => stream(sse(ANSWER_EVENTS)),
    }, { conversation: true }));
    page();
    const starters = await screen.findByRole("list", { name: "Suggested questions" });
    await userEvent.click(within(starters).getByRole("button", { name: /What is in Handbook\?/ }));
    expect(await screen.findByRole("button", { name: /Source 1: Refund policy, page 2/ })).toBeInTheDocument(); // inline chip, shown while or after streaming
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`/w/${WS}/chat?c=${CID}`));
    const message = mock.called("POST", `/v1/workspaces/${WS}/conversations/${CID}/messages`)[0]!;
    expect(message.body).toMatchObject({ content: "What is in Handbook?", stream: true, strategy: "auto" });
    expect(message.headers.get("accept")).toBe("text/event-stream");
    // once saved, the stored copy is shown with its quality chips
    const list = await screen.findByRole("list", { name: "Answer quality" });
    expect(list).toHaveTextContent("High · 85%");
    expect(list).toHaveTextContent("$0.002");
    expect(screen.getByRole("group", { name: "Rate this answer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "What about shipping?" })).toBeInTheDocument(); // the engine's follow-up
  });

  it("types a question with the composer, Enter sends and Shift+Enter does not", async () => {
    const mock = mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`POST /v1/workspaces/:ws/conversations/${CID}/messages`]: () => stream(sse(ANSWER_EVENTS)),
    }, { conversation: true }));
    page();
    const box = await screen.findByRole("textbox", { name: "Ask a question" });
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await userEvent.type(box, "First line{Shift>}{Enter}{/Shift}second line");
    expect(box).toHaveValue("First line\nsecond line");
    expect(mock.called("POST", /messages/)).toHaveLength(0);
    await userEvent.selectOptions(screen.getByLabelText("Mode"), "agent");
    await userEvent.type(box, "{Enter}");
    await waitFor(() => expect(mock.called("POST", /messages/)).toHaveLength(1));
    expect(mock.called("POST", /messages/)[0]!.body).toMatchObject({ content: "First line\nsecond line", strategy: "agent" });
    expect(box).toHaveValue("");
  });

  it("shows the agent's steps as they arrive, while it is still working", async () => {
    mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`GET /v1/workspaces/:ws/conversations/${CID}`]: () => ({ ...saved, messages: [] }),
    }, { conversation: true }));
    holdStreamOpen([
      ["step", { seq: 1, kind: "plan", summary: "Planned 1 step", latency_ms: 90 }],
      ["step", { seq: 2, kind: "search", summary: "Searched refunds", tool: "search_collection", latency_ms: 300 }],
    ]);
    page();
    await userEvent.type(await screen.findByRole("textbox", { name: "Ask a question" }), "compare refunds{Enter}");
    const steps = await screen.findByRole("region", { name: "Agent steps" });
    expect(steps).toHaveTextContent("Plan");
    expect(steps).toHaveTextContent("Searched refunds");
    expect(within(steps).getByRole("status")).toHaveTextContent("Working…");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
  });

  it("shows the engine's error with a way to try again", async () => {
    let attempts = 0;
    mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`POST /v1/workspaces/:ws/conversations/${CID}/messages`]: () => stream(++attempts === 1 ? sse([["error", { code: "provider_unavailable", message: "The model is not reachable" }]]) : sse(ANSWER_EVENTS)),
    }, { conversation: true }));
    page();
    await userEvent.type(await screen.findByRole("textbox", { name: "Ask a question" }), "hello there{Enter}");
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The answer could not be finished.");
    expect(alert).toHaveTextContent("The model is not reachable");
    await userEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("list", { name: "Answer quality" })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("shows a refusal from the server (a rejected request) as a failed answer", async () => {
    mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`POST /v1/workspaces/:ws/conversations/${CID}/messages`]: () => problem(400, "That question is too long"),
    }, { conversation: true }));
    page();
    await userEvent.type(await screen.findByRole("textbox", { name: "Ask a question" }), "hello there{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("That question is too long");
  });

  it("stops an answer that is still being written and says it was not saved", async () => {
    mockApi(routes({
      "POST /v1/workspaces/:ws/conversations": () => json({ id: CID, title: "", message_count: 0, created_at: iso(), updated_at: iso() }, 201),
      [`GET /v1/workspaces/:ws/conversations/${CID}`]: () => ({ ...saved, messages: [] }), // nothing is saved when an answer is stopped
    }, { conversation: true }));
    holdStreamOpen([["token", { text: "Refunds take " }]]);
    page();
    await userEvent.type(await screen.findByRole("textbox", { name: "Ask a question" }), "how long{Enter}");
    expect(await screen.findByText(/Refunds take/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText(/This answer was not saved/)).toBeInTheDocument();
    expect(screen.getByText(/Refunds take/)).toBeInTheDocument(); // what was written stays
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument(); // and a new question can be asked
  });

  it("opens a saved conversation, with its citation, and reads the cited passage", async () => {
    nav.search = `c=${CID}`;
    const text = "x".repeat(12) + "Refunds are issued within 14 days." + "y".repeat(30);
    const mock = mockApi(routes({
      [`GET /v1/workspaces/:ws/collections/${COL}/documents/doc1/parsed`]: () => json({ title: "Refund policy", text, characters: text.length, pages: [{ page: 2, char_start: 0, char_end: text.length }], headings: [], metadata: {}, warnings: [] }),
    }, { conversation: true }));
    page();
    expect(await screen.findByText("How long do refunds take?")).toBeInTheDocument();
    const chip = await screen.findByRole("button", { name: /Source 1: Refund policy, page 2/ });
    await act(async () => { await userEvent.click(chip); });
    const dialog = await screen.findByRole("dialog", { name: "Refund policy" });
    const mark = await within(dialog).findByText("Refunds are issued within 14 days.".slice(0, 38).trimEnd().length ? /Refunds are issued/ : "");
    expect(mark.tagName).toBe("MARK");
    expect(mock.called("GET", /parsed$/)).toHaveLength(1);
  });

  it("explains a conversation that cannot be opened", async () => {
    nav.search = `c=${CID}`;
    mockApi(routes({ [`GET /v1/workspaces/:ws/conversations/${CID}`]: () => problem(404, "That conversation is gone") }));
    page();
    expect(await screen.findByText("That conversation is gone")).toBeInTheDocument();
  });

  it("deletes a conversation after asking, and goes back to a new chat", async () => {
    nav.search = `c=${CID}`;
    const mock = mockApi(routes({ [`DELETE /v1/workspaces/:ws/conversations/${CID}`]: () => json(null, 204) }, { conversation: true }));
    page();
    await userEvent.click(await screen.findByRole("button", { name: "Delete Refund question" }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mock.called("DELETE", `/v1/workspaces/${WS}/conversations/${CID}`)).toHaveLength(1));
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith(`/w/${WS}/chat`));
  });
});
