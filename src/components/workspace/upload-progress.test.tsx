import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useDocuments } from "@/lib/api/hooks";
import { collection, doc, json, mockApi, problem, renderWithQuery, WS, type Handler } from "@/test/api-mock";
import { DocumentInspector } from "./document-inspector";
import { DocumentTable } from "./document-table";
import { ProjectPage } from "./project-page";
import { UploadDropzone } from "./upload-dropzone";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

const CID = "33333333-3333-4333-8333-333333333333";
const DOC = "44444444-4444-4444-8444-444444444444";
const JOB = "j1";
const enc = new TextEncoder();
const frame = (event: string, data: unknown) => enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
const snap = (state: string, progress: number, extra: Record<string, unknown> = {}) => ({ id: JOB, document_id: DOC, state, progress, attempts: 1, error: null, document_status: "processing", ...extra });

/** A job event stream the test can push to, and end. */
function jobStream() {
  const pushed: ((event: string, data: unknown) => void)[] = [];
  let close = () => {};
  const route: Handler = () =>
    new Response(
      new ReadableStream({
        start(c) {
          pushed.push((event, data) => c.enqueue(frame(event, data)));
          close = () => c.close();
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    );
  return { route, push: (event: string, data: unknown) => pushed.at(-1)!(event, data), end: () => close() };
}

const file = (name: string) => new File(["# text"], name, { type: "text/markdown" });
const uploaded = (over: Record<string, unknown> = {}) => doc({ id: DOC, title: "notes.md", status: "pending", job: { id: JOB, state: "queued", progress: 0, attempts: 1, error: null }, ...over });

async function choose(name = "notes.md") {
  await userEvent.upload(screen.getByLabelText(/Drop files here/), [file(name)]);
}

describe("UploadDropzone progress", () => {
  it("follows the engine's work on a file, stage by stage, and never moves the bar back", async () => {
    const stream = jobStream();
    mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: stream.route,
    });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await choose();
    const bar = await screen.findByRole("progressbar", { name: "Processing notes.md" });
    await act(async () => stream.push("job", snap("parsing", 20)));
    await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "20"));
    expect(bar).toHaveAttribute("aria-valuetext", "Reading the file, 20%");
    expect(screen.getByText("Reading the file · 20%")).toBeInTheDocument();
    await act(async () => stream.push("job", snap("embedding", 70)));
    await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "70"));
    await act(async () => stream.push("job", snap("embedding", 55))); // a late, older event
    await act(async () => stream.push("job", snap("indexing", 80)));
    await waitFor(() => expect(bar).toHaveAttribute("aria-valuenow", "80"));
    expect(screen.getByText("Making it searchable · 80%")).toBeInTheDocument();
  });

  it("shows it as ready when the job is done, refreshes the document list, and offers a preview", async () => {
    const stream = jobStream();
    const onPreview = vi.fn();
    const mock = mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: stream.route,
      [`GET /v1/workspaces/:ws/collections/${CID}/documents`]: () => ({ items: [], total: 0 }),
    });
    // the project's document list is on screen next to the dropzone
    function Probe() {
      const documents = useDocuments(WS, CID);
      return <p>{documents.data ? "list loaded" : "list loading"}</p>;
    }
    renderWithQuery(<><Probe /><UploadDropzone workspaceId={WS} collectionId={CID} onPreview={onPreview} /></>);
    await screen.findByText("list loaded");
    const listed = () => mock.called("GET", `/v1/workspaces/${WS}/collections/${CID}/documents`).length;
    await choose();
    await screen.findByRole("progressbar"); // the upload itself has refreshed the list by now
    const before = listed();
    await act(async () => stream.push("job", snap("embedding", 90)));
    await screen.findByText("Embedding the passages · 90%");
    expect(listed()).toBe(before); // progress alone does not refetch the list
    await act(async () => {
      stream.push("job", snap("done", 100, { document_status: "ready" }));
      stream.end();
    });
    expect(await screen.findByLabelText("Ready")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    await waitFor(() => expect(listed()).toBeGreaterThan(before)); // finishing does
    await userEvent.click(screen.getByRole("button", { name: /Preview/ }));
    expect(onPreview).toHaveBeenCalledWith({ id: DOC, title: "notes.md" });
  });

  it("shows why a file failed and starts it again on request, with the bar starting over", async () => {
    let streams = 0;
    const second = jobStream();
    const first = jobStream();
    const retried = vi.fn();
    mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: (call, params) => (++streams === 1 ? first.route(call, params) : second.route(call, params)),
      [`POST /v1/workspaces/:ws/jobs/${JOB}/retry`]: () => (retried(), json({ id: JOB })),
    });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await choose();
    await screen.findByRole("progressbar");
    await act(async () => {
      first.push("job", snap("parsing", 30));
      first.push("job", snap("failed", 30, { error: "could not read the file", document_status: "failed" }));
      first.end();
    });
    expect(await screen.findByText("could not read the file")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(retried).toHaveBeenCalledOnce());
    await act(async () => second.push("job", snap("queued", 0)));
    const bar = await screen.findByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuetext", "Waiting for its turn, 0%");
    expect(screen.queryByText("could not read the file")).toBeNull();
  });

  it("says when the live feed is lost, without losing the file", async () => {
    mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: () => problem(404, "Job not found"),
    });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await choose();
    expect(await screen.findByText(/Not live right now/)).toBeInTheDocument();
    expect(screen.getByText("notes.md")).toBeInTheDocument();
  });

  it("treats a deleted document as the end of the job", async () => {
    const stream = jobStream();
    mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: stream.route,
    });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await choose();
    await screen.findByRole("progressbar");
    await act(async () => stream.push("gone", { id: JOB }));
    expect(await screen.findByText("This document was deleted.")).toBeInTheDocument();
  });

  it("sends the token with the stream, since EventSource cannot", async () => {
    const stream = jobStream();
    const mock = mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(uploaded(), 201),
      [`GET /v1/workspaces/:ws/jobs/${JOB}/events`]: stream.route,
    });
    const { tokenStore } = await import("@/lib/api/token");
    tokenStore.set("secret-token", 3600);
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await choose();
    await screen.findByRole("progressbar");
    const call = mock.called("GET", `/v1/workspaces/${WS}/jobs/${JOB}/events`)[0]!;
    expect(call.headers.get("authorization")).toBe("Bearer secret-token");
    expect(call.headers.get("accept")).toBe("text/event-stream");
    tokenStore.clear();
  });
});

// ---- the preview: parsed text and chunks -------------------------------------------------------

const TEXT = "Billing basics.\nRefunds are issued within 14 days of the charge. Metered usage is not refundable.\nShipping takes two days.";
const chunk = (n: number, over: Record<string, unknown> = {}) => ({
  id: `k${n}`, ordinal: n, text: `Chunk number ${n} text`, char_start: TEXT.indexOf("Refunds"), char_end: TEXT.indexOf("Refunds") + 49, page: 1, heading_path: ["Billing"],
  kind: "chunk", token_count: 12 + n, summary: null, keywords: [], questions: [], context: null, language: "en", parent_id: null, ...over,
});
const PARSED = { title: "notes", text: TEXT, characters: TEXT.length, pages: [{ page: 1, char_start: 0, char_end: TEXT.length }], headings: [{ level: 1, text: "Billing basics.", char_start: 0, page: 1 }], metadata: {}, warnings: ["Two pages had no text layer"] };

const inspectorRoutes = (over: Record<string, Handler> = {}) => ({
  [`GET /v1/workspaces/:ws/collections/${CID}/documents/${DOC}/parsed`]: () => json(PARSED),
  [`GET /v1/workspaces/:ws/collections/${CID}/documents/${DOC}/chunks`]: (call: { query: URLSearchParams }) => {
    const offset = Number(call.query.get("offset") ?? 0);
    const kind = call.query.get("kind");
    if (kind === "parent") return json({ items: [chunk(0, { kind: "parent", text: "A parent chunk" })], total: 1 });
    return json({ items: Array.from({ length: Math.min(15, 40 - offset) }, (_, i) => chunk(offset + i)), total: 40 });
  },
  ...over,
});

const inspect = () => renderWithQuery(<TooltipProvider><DocumentInspector workspaceId={WS} collectionId={CID} document={{ id: DOC, title: "notes.md" }} onClose={() => {}} /></TooltipProvider>);

describe("DocumentInspector", () => {
  it("shows what the engine read: size, pages, headings, warnings and the text with page markers", async () => {
    mockApi(inspectorRoutes());
    inspect();
    const dialog = await screen.findByRole("dialog", { name: "notes.md" });
    expect(await within(dialog).findByText(/Refunds are issued within 14 days/)).toBeInTheDocument();
    expect(within(dialog).getByText(`${TEXT.length} characters`)).toBeInTheDocument();
    expect(within(dialog).getByText("1 page")).toBeInTheDocument();
    expect(within(dialog).getByText("1 heading")).toBeInTheDocument();
    expect(within(dialog).getByRole("list", { name: "Parsing warnings" })).toHaveTextContent("Two pages had no text layer");
    expect(within(dialog).queryByText(/cited place is not in the text/)).toBeNull(); // no citation here, so no such notice
  });

  it("explains a document that has not been parsed yet", async () => {
    mockApi(inspectorRoutes({ [`GET /v1/workspaces/:ws/collections/${CID}/documents/${DOC}/parsed`]: () => problem(404, "This document has not been parsed yet") }));
    inspect();
    expect(await screen.findByText("This document has not been parsed yet")).toBeInTheDocument();
  });

  it("browses the chunks a page at a time, and by kind", async () => {
    const mock = mockApi(inspectorRoutes());
    inspect();
    await userEvent.click(await screen.findByRole("tab", { name: "Chunks" }));
    expect(await screen.findByText("1–15 of 40 chunks")).toBeInTheDocument();
    expect(screen.getByText("Chunk number 0 text")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Previous/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("16–30 of 40 chunks")).toBeInTheDocument();
    expect(mock.calls.some((c) => c.query.get("offset") === "15" && c.query.get("limit") === "15")).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("31–40 of 40 chunks")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled(); // the last page
    await userEvent.selectOptions(screen.getByLabelText("Show"), "parent");
    expect(await screen.findByText("1–1 of 1 chunk")).toBeInTheDocument(); // back to the first page for a new filter
    expect(screen.getByText("A parent chunk")).toBeInTheDocument();
    expect(screen.getByText("parent")).toBeInTheDocument();
  });

  it("shows the enrichment the engine added to a chunk, and lets a long one be read whole", async () => {
    const long = "word ".repeat(120).trim();
    mockApi(inspectorRoutes({
      [`GET /v1/workspaces/:ws/collections/${CID}/documents/${DOC}/chunks`]: () => json({ items: [chunk(0, { text: long, summary: "About refunds", keywords: ["refund", "days"], questions: ["How long do refunds take?"] })], total: 1 }),
    }));
    inspect();
    await userEvent.click(await screen.findByRole("tab", { name: "Chunks" }));
    expect(await screen.findByText("About refunds")).toBeInTheDocument();
    expect(screen.getByText("refund, days")).toBeInTheDocument();
    expect(screen.getByText("How long do refunds take?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show the whole chunk" }));
    expect(screen.getByText(long)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show less" })).toBeInTheDocument();
  });

  it("shows a chunk in its place in the text", async () => {
    mockApi(inspectorRoutes());
    inspect();
    await userEvent.click(await screen.findByRole("tab", { name: "Chunks" }));
    await userEvent.click((await screen.findAllByRole("button", { name: /Show in text/ }))[0]!);
    const mark = await screen.findByText(/Refunds are issued within 14 days/);
    expect(mark.tagName).toBe("MARK");
    expect(screen.getByRole("tab", { name: "Parsed text" })).toHaveAttribute("aria-selected", "true");
  });

  it("says when the chunks cannot be loaded", async () => {
    mockApi(inspectorRoutes({ [`GET /v1/workspaces/:ws/collections/${CID}/documents/${DOC}/chunks`]: () => problem(404, "That document is gone") }));
    inspect();
    await userEvent.click(await screen.findByRole("tab", { name: "Chunks" }));
    expect(await screen.findByText("That document is gone")).toBeInTheDocument();
  });
});

describe("previews from the document list", () => {
  it("offers a preview for a ready document only", async () => {
    const onPreview = vi.fn();
    renderWithQuery(
      <DocumentTable
        workspaceId={WS}
        collectionId={CID}
        onPreview={onPreview}
        documents={[doc(), doc({ id: "d2", title: "busy.pdf", status: "processing", job: { id: "j2", state: "parsing", progress: 5, attempts: 1, error: null } })] as never}
      />,
    );
    expect(screen.queryByRole("button", { name: "Preview busy.pdf" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Preview refunds.md" }));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ title: "refunds.md" }));
  });
});

describe("ProjectPage tabs", () => {
  const page = (graph: boolean) => {
    mockApi({
      [`GET /v1/workspaces/:ws/collections/${CID}`]: () => collection({ graph: { enabled: graph } }),
      [`GET /v1/workspaces/:ws/collections/${CID}/documents`]: () => ({ items: [doc({ id: DOC, title: "notes.md" })], total: 1 }),
      ...inspectorRoutes(),
      [`GET /v1/workspaces/:ws/collections/${CID}/graph`]: () => ({ config: { enabled: true }, state: {}, entities: 0, relations: 0, communities: 0, top_entities: [] }),
    });
    return renderWithQuery(<TooltipProvider><ProjectPage workspaceId={WS} collectionId={CID} /></TooltipProvider>);
  };

  it("has a knowledge graph tab only when the project has a graph", async () => {
    page(true);
    const tab = await screen.findByRole("tab", { name: "Knowledge graph" });
    expect(screen.getByRole("tab", { name: "Documents" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(tab);
    expect(await screen.findByText("The graph is empty")).toBeInTheDocument();
  });

  it("is just the document list when there is no graph", async () => {
    page(false);
    expect(await screen.findByRole("table", { name: "Documents in this project" })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("opens the preview of a ready document from the list", async () => {
    page(false);
    await userEvent.click(await screen.findByRole("button", { name: "Preview notes.md" }));
    const dialog = await screen.findByRole("dialog", { name: "notes.md" });
    expect(await within(dialog).findByText(/Refunds are issued/)).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
