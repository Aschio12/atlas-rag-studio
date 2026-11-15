import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { collection, doc, json, mockApi, problem, renderWithQuery, WS } from "@/test/api-mock";
import { ProjectPage } from "./project-page";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}));

const CID = "33333333-3333-4333-8333-333333333333";
const JOB = "55555555-5555-4555-8555-555555555555";

function routes(over: Record<string, () => unknown> = {}) {
  return {
    "GET /v1/workspaces/:ws/collections/:cid": () => collection({ graph: { enabled: true } }),
    "GET /v1/workspaces/:ws/collections/:cid/documents": () => ({
      items: [
        doc(),
        doc({ id: "d2", title: "contract.pdf", size_bytes: 3 * 1024 * 1024, status: "processing", job: { id: "j2", state: "embedding", progress: 60, attempts: 1, error: null } }),
        doc({ id: "d3", title: "broken.docx", status: "failed", job: { id: JOB, state: "failed", progress: 10, attempts: 3, error: "could not read the file" } }),
        doc({ id: "d4", title: "queued.md", status: "pending", job: null }),
      ],
      total: 4,
    }),
    ...over,
  };
}

beforeEach(() => replace.mockClear());

describe("ProjectPage", () => {
  it("shows what the project is and how it was set up", async () => {
    mockApi(routes());
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Handbook" })).toBeInTheDocument();
    expect(screen.getByText("Policies and onboarding")).toBeInTheDocument();
    for (const chip of ["3 files", "Recursive", "fake-embed", "Graph"]) expect(screen.getByText(chip)).toBeInTheDocument();
  });

  it("lists documents with their status, progress and failure reason", async () => {
    mockApi(routes());
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    const table = await screen.findByRole("table", { name: "Documents in this project" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    expect(within(rows[0]!).getByText("Ready")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("2 KB")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Processing 60%")).toBeInTheDocument();
    expect(within(rows[1]!).getByRole("progressbar", { name: "Processing contract.pdf" })).toHaveAttribute("aria-valuenow", "60");
    expect(within(rows[2]!).getByText("Failed")).toBeInTheDocument();
    expect(within(rows[2]!).getByText("could not read the file")).toBeInTheDocument();
    expect(within(rows[3]!).getByText("Waiting")).toBeInTheDocument();
  });

  it("retries a failed document", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/jobs/:id/retry": () => json({}, 200) }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Retry broken.docx" }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/jobs/${JOB}/retry`)).toHaveLength(1));
  });

  it("offers retry only for failed documents", async () => {
    mockApi(routes());
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    await screen.findByRole("table");
    expect(screen.getAllByRole("button", { name: /^Retry / })).toHaveLength(1);
  });

  it("deletes a document after confirming", async () => {
    const api = mockApi(routes({ "DELETE /v1/workspaces/:ws/collections/:cid/documents/:id": () => json(null, 204) }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete refunds.md" }));
    const dialog = await screen.findByRole("dialog", { name: /Delete “refunds.md”/ });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete document" }));
    await waitFor(() => expect(api.called("DELETE", `/v1/workspaces/${WS}/collections/${CID}/documents/44444444-4444-4444-8444-444444444444`)).toHaveLength(1));
  });

  it("says what to do when there are no documents yet", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections/:cid/documents": () => ({ items: [], total: 0 }) }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    expect(await screen.findByText("Nothing here yet")).toBeInTheDocument();
    expect(screen.getByLabelText(/Drop files here/)).toBeInTheDocument();
  });

  it("deletes the whole project after confirming and goes back to the list", async () => {
    const api = mockApi(routes({ "DELETE /v1/workspaces/:ws/collections/:cid": () => json(null, 204) }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    await userEvent.click(await screen.findByRole("button", { name: /Delete project/ }));
    const dialog = await screen.findByRole("dialog", { name: /Delete “Handbook”/ });
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete project" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/w/${WS}/projects`));
    expect(api.called("DELETE", `/v1/workspaces/${WS}/collections/${CID}`)).toHaveLength(1);
  });

  it("explains a project that does not exist", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections/:cid": () => problem(404, "Collection not found") as never }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("This project doesn't exist");
    expect(screen.queryByRole("button", { name: /try again/i })).toBeNull(); // retrying a 404 would not help
    await userEvent.click(screen.getByRole("button", { name: "Back to projects" }));
    expect(replace).toHaveBeenCalledWith(`/w/${WS}/projects`);
  });

  it("explains an engine failure and retries", async () => {
    let fail = true;
    mockApi(routes({ "GET /v1/workspaces/:ws/collections/:cid": () => (fail ? problem(500, "boom") : collection()) as never }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't load this project");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { level: 1, name: "Handbook" })).toBeInTheDocument();
  });

  it("keeps the project visible when only the documents fail to load", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections/:cid/documents": () => problem(500, "docs down") as never }));
    renderWithQuery(<ProjectPage workspaceId={WS} collectionId={CID} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Handbook" })).toBeInTheDocument();
    expect(await screen.findByText("Can't load documents")).toBeInTheDocument();
  });
});
