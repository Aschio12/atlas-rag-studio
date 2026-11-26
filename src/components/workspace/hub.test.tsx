import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { collection, doc, iso, json, mockApi, problem, renderWithQuery, run, workspace, WS } from "@/test/api-mock";
import { parseTab, WorkspaceHub } from "./workspace-hub";
import { UploadDropzone } from "./upload-dropzone";

const replace = vi.fn();
const push = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => `/w/${WS}/projects`,
  useSearchParams: () => new URLSearchParams(search),
}));

const CID = "33333333-3333-4333-8333-333333333333";
const team = (over: Record<string, unknown> = {}) => ({
  id: "t1", name: "report-team", description: "Researches and writes a cited report", roles: ["Researcher", "Critic", "Writer"],
  created_at: iso(-1000), updated_at: iso(-1000), ...over,
});

function routes(over: Record<string, () => unknown> = {}) {
  return {
    "GET /v1/workspaces": () => ({ items: [workspace()], total: 1 }),
    "GET /v1/workspaces/:ws/collections": () => ({ items: [collection()], total: 1 }),
    "GET /v1/workspaces/:ws/runs": () => ({ items: [], total: 0 }),
    "GET /v1/workspaces/:ws/teams": () => [],
    "GET /v1/workspaces/:ws/agents": () => [],
    "GET /v1/workspaces/:ws/agent-templates": () => [],
    "GET /v1/workspaces/:ws/agent-options": () => ({ models: ["fake-llm"], tools: [{ name: "search_collection", description: "" }], reranker: false }),
    "GET /v1/workspaces/:ws/automations": () => [],
    "GET /v1/workspaces/:ws/sources": () => [],
    "GET /v1/workspaces/:ws/teams/template": () => ({ yaml: "name: report-team\nroles: []\n" }),
    "GET /v1/workspaces/:ws/collections/:cid/sources": () => ({ items: [], total: 0 }),
    ...over,
  };
}

beforeEach(() => {
  replace.mockClear();
  push.mockClear();
  search = "";
});

describe("parseTab", () => {
  it("accepts the four tabs and falls back to agents", () => {
    expect(["agents", "teams", "automations", "import"].map(parseTab)).toEqual(["agents", "teams", "automations", "import"]);
    expect([null, "", "projects", "TEAMS"].map(parseTab)).toEqual(["agents", "agents", "agents", "agents"]);
  });
});

describe("ConfirmDialog", () => {
  it("runs the action, then closes; shows the reason and stays open when it fails", async () => {
    const onClose = vi.fn();
    const fail = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(undefined);
    renderWithQuery(<ConfirmDialog open title="Delete it?" description="Gone for good." confirmLabel="Delete" onConfirm={fail} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Delete it?" })).toHaveAccessibleDescription("Gone for good.");
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something unexpected went wrong");
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("can be cancelled", async () => {
    const onClose = vi.fn();
    renderWithQuery(<ConfirmDialog open title="t" description="d" confirmLabel="Go" onConfirm={vi.fn()} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("UploadDropzone", () => {
  const file = (name: string) => new File(["# text"], name, { type: "text/markdown" });

  it("uploads each chosen file and shows each result, one failure not stopping the rest", async () => {
    let n = 0;
    const api = mockApi({
      "POST /v1/workspaces/:ws/collections/:cid/documents": () => (++n === 2 ? problem(415, "This PDF could not be read") : json(doc(), 201)) as never,
    });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    await userEvent.upload(screen.getByLabelText(/Drop files here/), [file("a.md"), file("b.pdf"), file("c.md")]);
    const list = await screen.findByRole("list", { name: "Uploads" });
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(3));
    await waitFor(() => expect(within(list).queryByLabelText("Uploading")).toBeNull());
    expect(api.called("POST", `/v1/workspaces/${WS}/collections/${CID}/documents`)).toHaveLength(3);
    expect(within(list).getAllByLabelText("Ready")).toHaveLength(2); // this fake reply is a document that is ready already
    expect(within(list).getByLabelText("Failed").closest("li")).toHaveTextContent("This PDF could not be read");
  });

  it("takes files dropped on it", async () => {
    const api = mockApi({ "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(doc(), 201) });
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} />);
    fireEvent.drop(screen.getByText("Drop files here, or choose them").closest("label")!, { dataTransfer: { files: [file("dropped.md")] } });
    await waitFor(() => expect(screen.getByText("dropped.md")).toBeInTheDocument());
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/collections/${CID}/documents`)).toHaveLength(1));
  });

  it("accepts only the kinds the engine can read and can be disabled", () => {
    renderWithQuery(<UploadDropzone workspaceId={WS} collectionId={CID} disabled />);
    const input = screen.getByLabelText(/Drop files here/);
    expect(input).toHaveAttribute("accept", expect.stringContaining(".pdf"));
    expect(input).toBeDisabled();
  });
});

describe("WorkspaceHub", () => {
  it("names the workspace and starts on My agents", async () => {
    mockApi(routes());
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Acme Support" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "My agents" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("No agent runs yet")).toBeInTheDocument();
  });

  it("puts the chosen tab in the address, and opens the one the address names", async () => {
    mockApi(routes());
    search = "tab=automations";
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("No automations yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "AI teams" }));
    expect(replace).toHaveBeenCalledWith(`/w/${WS}/projects?tab=teams`, { scroll: false });
  });

  it("lists agent runs with their status", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/runs": () => ({ items: [run(), run({ id: "r2", kind: "research", question: "Summarise", status: "failed", error: "model down" })], total: 2 }) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("Compare refunds and shipping")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
  });

  it("lists projects with a date chip, tag chips and a menu to delete", async () => {
    const api = mockApi(
      routes({
        "DELETE /v1/workspaces/:ws/collections/:cid": () => json(null, 204),
      }),
    );
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    const row = (await screen.findByRole("link", { name: /Handbook/ })).closest("li")!;
    expect(within(row).getByText("3 files")).toBeInTheDocument();
    expect(within(row).getByText("Recursive")).toBeInTheDocument();
    expect(within(row).getByText(/\d{1,2} \w{3} \d{4}/)).toBeInTheDocument();
    await userEvent.click(within(row).getByRole("button", { name: "Actions for Handbook" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Delete/ }));
    const dialog = await screen.findByRole("dialog", { name: /Delete “Handbook”/ });
    expect(dialog).toHaveAccessibleDescription(/3 documents/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete project" }));
    await waitFor(() => expect(api.called("DELETE", `/v1/workspaces/${WS}/collections/${CID}`)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("filters a long project list", async () => {
    const many = Array.from({ length: 7 }, (_, i) => collection({ id: `c${i}`, name: i === 3 ? "Contracts" : `Project ${i}` }));
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => ({ items: many, total: 7 }) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.type(await screen.findByRole("searchbox", { name: "Filter projects" }), "contr");
    expect(screen.getAllByRole("link", { name: /Contracts|Project/ })).toHaveLength(1);
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText(/No project is called/)).toBeInTheDocument();
  });

  it("shows an empty and an error state for projects", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }) }));
    const { unmount } = renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findAllByRole("heading", { name: "No projects yet" })).not.toHaveLength(0);
    unmount();
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => problem(500, "down") as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect((await screen.findAllByText("Can't load projects")).length).toBeGreaterThan(0);
  });

  it("creates a project and opens it", async () => {
    mockApi(routes({ "POST /v1/workspaces/:ws/collections": () => json(collection({ id: "fresh", name: "Fresh" }), 201) as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: /New project/ }));
    const dialog = await screen.findByRole("dialog", { name: "New project" });
    await userEvent.type(within(dialog).getByLabelText("Name"), "Fresh");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/w/${WS}/projects/fresh`));
  });

  it("renames the workspace", async () => {
    const api = mockApi(routes({ "PATCH /v1/workspaces/:ws": () => json(workspace({ name: "Acme Global" })) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: "Workspace settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Workspace settings" });
    const name = within(dialog).getByLabelText("Name");
    expect(name).toHaveValue("Acme Support");
    await userEvent.clear(name);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Give it a name.")).toBeInTheDocument();
    await userEvent.type(name, "Acme Global");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.called("PATCH", `/v1/workspaces/${WS}`)[0]!.body).toEqual({ name: "Acme Global" }));
  });

  it("says when you may not rename it", async () => {
    mockApi(routes({ "PATCH /v1/workspaces/:ws": () => problem(403, "Requires admin") as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: "Workspace settings" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), " 2");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("don't have permission");
  });

  it("remembers a favourite", async () => {
    mockApi(routes());
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    const star = await screen.findByRole("button", { name: "Add to favourites" });
    await userEvent.click(star);
    expect(screen.getByRole("button", { name: "Remove from favourites" })).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(`atlas.favourite.${WS}`)).toBe("yes");
  });
});

describe("teams tab", () => {
  beforeEach(() => {
    search = "tab=teams";
  });

  it("explains an empty list and lists teams with their roles", async () => {
    mockApi(routes());
    const { unmount } = renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("No teams yet")).toBeInTheDocument();
    unmount();
    mockApi(routes({ "GET /v1/workspaces/:ws/teams": () => [team()] }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("report-team")).toBeInTheDocument();
    for (const role of ["Researcher", "Critic", "Writer"]) expect(screen.getByText(role)).toBeInTheDocument();
  });

  it("builds a team visually and saves it as YAML", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/teams": () => json(team(), 201) as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click((await screen.findAllByRole("button", { name: /New team/ }))[0]!);
    const dialog = await screen.findByRole("dialog", { name: "New team" });
    await userEvent.type(await within(dialog).findByLabelText("Team name"), "report-team");
    expect(within(dialog).getByRole("list", { name: "Roles and handoffs" })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove critic" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Create team" }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/teams`)).toHaveLength(1));
    const { yaml } = api.called("POST", `/v1/workspaces/${WS}/teams`)[0]!.body as { yaml: string };
    expect(yaml).toContain('name: "report-team"');
    expect(yaml).not.toContain("kind: critic");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the engine's explanation when a team is refused", async () => {
    mockApi(routes({ "POST /v1/workspaces/:ws/teams": () => problem(409, "A team named 'x' already exists") as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click((await screen.findAllByRole("button", { name: /New team/ }))[0]!);
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(await within(dialog).findByLabelText("Team name"), "x");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create team" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("already exists");
  });

  it("deletes a team after confirming", async () => {
    const api = mockApi(routes({ "GET /v1/workspaces/:ws/teams": () => [team()], "DELETE /v1/workspaces/:ws/teams/:id": () => json(null, 204) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: "Actions for report-team" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Delete/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete team" }));
    await waitFor(() => expect(api.called("DELETE", `/v1/workspaces/${WS}/teams/t1`)).toHaveLength(1));
  });
});

describe("import tab", () => {
  beforeEach(() => {
    search = "tab=import";
  });

  it("asks for a project first when there is none", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("Create a project first")).toBeInTheDocument();
  });

  it("imports into the chosen project", async () => {
    mockApi(
      routes({
        "GET /v1/workspaces/:ws/collections": () => ({ items: [collection(), collection({ id: "c2", name: "Contracts" })], total: 2 }),
      }),
    );
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    const select = await screen.findByLabelText("Import into");
    expect(select).toHaveValue(CID);
    await userEvent.selectOptions(select, "c2");
    expect(select).toHaveValue("c2");
    expect(screen.getByRole("link", { name: "the project" })).toHaveAttribute("href", `/w/${WS}/projects/c2`);
  });

  it("checks a web address before sending it, then adds the page", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/collections/:cid/documents/url": () => json(doc(), 201) }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    const input = await screen.findByLabelText("Add a web page");
    await userEvent.type(input, "not a url");
    await userEvent.click(screen.getByRole("button", { name: "Add page" }));
    expect(await screen.findByText(/starting with http/)).toBeInTheDocument();
    expect(api.called("POST", `/v1/workspaces/${WS}/collections/${CID}/documents/url`)).toHaveLength(0);
    await userEvent.clear(input);
    await userEvent.type(input, "https://example.com/policy");
    await userEvent.click(screen.getByRole("button", { name: "Add page" }));
    await waitFor(() => expect(api.calls.find((c) => c.path.endsWith("/documents/url"))!.body).toEqual({ url: "https://example.com/policy" }));
    await waitFor(() => expect(input).toHaveValue(""));
  });

  it("shows the engine's reason when a page is refused", async () => {
    mockApi(routes({ "POST /v1/workspaces/:ws/collections/:cid/documents/url": () => problem(400, "That address is not allowed") as never }));
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    await userEvent.type(await screen.findByLabelText("Add a web page"), "http://10.0.0.1/admin");
    await userEvent.click(screen.getByRole("button", { name: "Add page" }));
    expect(await screen.findByText("That address is not allowed")).toBeInTheDocument();
  });

  it("lists every connector with its last sync log, and syncs one on request", async () => {
    const source = {
      id: "s1", collection_id: CID, collection_name: "Handbook", name: "docs.example.com", type: "web", status: "done", config: {}, error: null,
      document_count: 12, started_at: iso(-3_700_000), finished_at: iso(-3_600_000), last_synced_at: iso(-3_600_000), created_at: iso(-9_000_000),
      stats: { created: 11, failed: 1, log: [{ item: "https://docs.example.com/a", outcome: "created" }, { item: "https://docs.example.com/b", outcome: "failed", error: "HTTP 500" }] },
    };
    const api = mockApi(
      routes({
        "GET /v1/workspaces/:ws/sources": () => [source],
        "POST /v1/workspaces/:ws/collections/:cid/sources/:sid/sync": () => json({ ...source, status: "running" }, 202),
      }),
    );
    renderWithQuery(<WorkspaceHub workspaceId={WS} />);
    expect(await screen.findByText("docs.example.com")).toBeInTheDocument();
    expect(screen.getByText(/into Handbook · 12 documents/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Last sync log/ }));
    const lines = within(screen.getByRole("list", { name: "Sync log of docs.example.com" })).getAllByRole("listitem");
    expect(lines[0]).toHaveTextContent("HTTP 500"); // failures come first
    await userEvent.click(screen.getByRole("button", { name: "Sync docs.example.com now" }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/collections/${CID}/sources/s1/sync`)).toHaveLength(1));
  });
});
