import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectBody } from "@/components/workspace/new-project-dialog";
import { TEMPLATES } from "@/lib/templates";
import { collection, iso, job, json, mockApi, problem, renderWithQuery, run, WS } from "@/test/api-mock";
import { ActivityFeed } from "./activity-feed";
import { CollectionCard } from "./collection-card";
import { HomePage } from "./home-page";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => `/w/${WS}`,
  useSearchParams: () => new URLSearchParams(),
}));

const evalRun = (over: Record<string, unknown> = {}) => ({
  id: "77777777-7777-4777-8777-777777777777", suite: "kestrel", config_name: "hybrid", status: "completed", progress: 100,
  metrics: {}, error: null, created_at: iso(-500_000), finished_at: iso(-480_000), ...over,
});

function routes(over: Record<string, () => unknown> = {}) {
  return {
    "GET /v1/workspaces/:ws/collections": () => ({
      items: [
        collection(),
        collection({ id: "c2", name: "Contracts", description: "", document_count: 1, chunking_strategy: "parent_child", graph: { enabled: true } }),
      ],
      total: 2,
    }),
    "GET /v1/workspaces/:ws/jobs": () => ({ items: [job()], total: 1 }),
    "GET /v1/workspaces/:ws/runs": () => ({ items: [run()], total: 1 }),
    "GET /v1/workspaces/:ws/eval/runs": () => [evalRun()],
    ...over,
  };
}

beforeEach(() => push.mockClear());

describe("CollectionCard", () => {
  it("links to the project and shows what it holds", () => {
    renderWithQuery(<CollectionCard workspaceId={WS} project={collection({ document_count: 1, graph: { enabled: true } }) as never} />);
    const link = screen.getByRole("link", { name: /Handbook/ });
    expect(link).toHaveAttribute("href", `/w/${WS}/projects/33333333-3333-4333-8333-333333333333`);
    expect(within(link).getByText("1 file")).toBeInTheDocument();
    expect(within(link).getByText("Recursive")).toBeInTheDocument();
    expect(within(link).getByText("Graph")).toBeInTheDocument();
    expect(within(link).getByText("Policies and onboarding")).toBeInTheDocument();
  });

  it("says so when a project has no description", () => {
    renderWithQuery(<CollectionCard workspaceId={WS} project={collection({ description: "" }) as never} />);
    expect(screen.getByText("No description yet.")).toBeInTheDocument();
  });
});

describe("HomePage", () => {
  it("greets you and lists the projects with their file counts", async () => {
    mockApi(routes());
    renderWithQuery(<HomePage workspaceId={WS} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("What do you want to work on today?");
    // while the requests are out, the page announces what it is loading (projects and activity)
    expect(screen.getAllByRole("status").map((r) => r.textContent)).toContain("Loading projects");
    const handbook = await screen.findByRole("link", { name: /Handbook/ });
    expect(within(handbook).getByText("3 files")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Contracts/ })).toHaveTextContent("Parent and child");
  });

  it("invites you to create the first project when there are none", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }) }));
    renderWithQuery(<HomePage workspaceId={WS} />);
    expect(await screen.findByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: /New project/ })[1]!);
    expect(await screen.findByRole("dialog", { name: "New project" })).toBeInTheDocument();
  });

  it("explains a failure to load projects and can try again", async () => {
    let fail = true;
    mockApi(routes({ "GET /v1/workspaces/:ws/collections": () => (fail ? problem(500, "boom") : { items: [collection()], total: 1 }) as never }));
    renderWithQuery(<HomePage workspaceId={WS} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't load your projects");
    expect(screen.getByText("request req-test")).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("link", { name: /Handbook/ })).toBeInTheDocument();
  });

  it("creates a project from the plus button and opens it", async () => {
    const api = mockApi(
      routes({
        "POST /v1/workspaces/:ws/collections": () => json(collection({ id: "new-id", name: "Policies" }), 201) as never,
      }),
    );
    renderWithQuery(<HomePage workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: "New project" }));
    const dialog = await screen.findByRole("dialog", { name: "New project" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(await within(dialog).findByText("Give it a name.")).toBeInTheDocument(); // no request yet
    expect(api.called("POST", `/v1/workspaces/${WS}/collections`)).toHaveLength(0);
    await userEvent.type(within(dialog).getByLabelText("Name"), "Policies");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/w/${WS}/projects/new-id`));
    expect(api.called("POST", `/v1/workspaces/${WS}/collections`)[0]!.body).toEqual({
      name: "Policies", description: "", chunking_strategy: "recursive",
    });
  });

  it("shows the engine's reason when creating fails and keeps what was typed", async () => {
    mockApi(routes({ "POST /v1/workspaces/:ws/collections": () => problem(409, "A project named Handbook already exists") as never }));
    renderWithQuery(<HomePage workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: "New project" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Handbook");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("already exists");
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Handbook");
    expect(push).not.toHaveBeenCalled();
  });

  it("searching the templates and picking one fills the project form in", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/collections": () => json(collection({ id: "c9" }), 201) as never }));
    renderWithQuery(<HomePage workspaceId={WS} />);
    await userEvent.type(await screen.findByRole("searchbox", { name: "Search templates" }), "contracts");
    await userEvent.click(await screen.findByRole("button", { name: /Contracts and policies/ }));
    const dialog = await screen.findByRole("dialog", { name: "New project" });
    expect(within(dialog).getByLabelText("Start from")).toHaveValue("contracts");
    expect(within(dialog).getByLabelText("How to cut documents into passages")).toHaveValue("parent_child");
    expect(within(dialog).getByRole("checkbox", { name: /knowledge graph/ })).toBeChecked();
    await userEvent.type(within(dialog).getByLabelText("Name"), "NDAs");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(api.called("POST", `/v1/workspaces/${WS}/collections`)[0]!.body).toMatchObject({
      name: "NDAs", chunking_strategy: "parent_child", graph: { enabled: true },
      chunking_config: { parent_tokens: 1200, child_tokens: 200 },
    });
  });

  it("says when no template matches", async () => {
    mockApi(routes());
    renderWithQuery(<HomePage workspaceId={WS} />);
    await userEvent.type(await screen.findByRole("searchbox"), "zzzz");
    expect(await screen.findByText(/No template matches/)).toBeInTheDocument();
  });

  it("shows activity from ingestion, runs and evaluations, newest first", async () => {
    mockApi(routes());
    renderWithQuery(<HomePage workspaceId={WS} />);
    const feed = await screen.findByRole("complementary", { name: "Activity" });
    await within(feed).findByText("refunds.md is ready");
    const titles = within(feed).getAllByRole("listitem").map((li) => li.querySelector("p")!.textContent);
    expect(titles).toEqual(["refunds.md is ready", expect.stringMatching(/^Agent: Compare/), "Evaluation of kestrel (hybrid)"]);
    expect(within(feed).getByRole("link", { name: "See all tasks" })).toHaveAttribute("href", `/w/${WS}/tasks`);
  });

  it("refreshing the activity asks the engine again", async () => {
    const api = mockApi(routes());
    renderWithQuery(<HomePage workspaceId={WS} />);
    await screen.findByText("refunds.md is ready");
    await userEvent.click(screen.getByRole("button", { name: "Refresh activity" }));
    await waitFor(() => expect(api.called("GET", `/v1/workspaces/${WS}/jobs`).length).toBeGreaterThan(1));
  });

  it("keeps the projects usable when only the activity fails", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/jobs": () => problem(500, "jobs down") as never }));
    renderWithQuery(<HomePage workspaceId={WS} />);
    expect(await screen.findByRole("link", { name: /Handbook/ })).toBeInTheDocument();
    expect(await screen.findByText("Can't load activity")).toBeInTheDocument();
  });
});

describe("ActivityFeed", () => {
  const base = { loading: false, onRefresh: () => {}, tasksHref: "/t", now: Date.parse("2026-11-15T12:00:00Z") };

  it("shows progress for work in flight", () => {
    renderWithQuery(
      <ActivityFeed
        {...base}
        items={[{ id: "1", kind: "ingest", title: "Processing a.pdf", detail: "Step: embedding", label: "Processing", tone: "info", progress: 60, at: "2026-11-15T11:58:00Z", sourceId: "j", action: null }]}
      />,
    );
    expect(screen.getByRole("progressbar", { name: "Progress" })).toHaveAttribute("aria-valuenow", "60");
    expect(screen.getByText("2 min ago")).toBeInTheDocument();
  });

  it("says there is nothing yet, and shows skeletons while loading", () => {
    const { rerender, client } = renderWithQuery(<ActivityFeed {...base} items={[]} />);
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
    rerender(<ActivityFeed {...base} items={[]} loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading activity");
    expect(client).toBeDefined();
  });
});

describe("projectBody", () => {
  it("sends only what was chosen", () => {
    expect(projectBody({ name: " Notes ", description: " x " })).toEqual({ name: "Notes", description: "x", chunking_strategy: "recursive" });
  });
  it("uses a template's sizes and graph", () => {
    const t = TEMPLATES.find((x) => x.id === "research")!;
    expect(projectBody({ name: "P", description: "", template: t })).toMatchObject({
      chunking_strategy: "parent_child", chunking_config: t.chunking, graph: { enabled: true },
    });
  });
  it("drops a template's sizes when another strategy was picked", () => {
    const t = TEMPLATES.find((x) => x.id === "research")!;
    const body = projectBody({ name: "P", description: "", template: t, strategy: "fixed", graph: false });
    expect(body.chunking_strategy).toBe("fixed");
    expect(body.chunking_config).toBeUndefined();
    expect(body.graph).toBeUndefined();
  });
});

