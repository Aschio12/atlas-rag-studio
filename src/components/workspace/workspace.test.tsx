import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppFrame } from "@/components/app-frame";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { tokenStore } from "@/lib/api";
import type { Workspace } from "@/lib/api/types";
import { AuthProvider } from "@/lib/auth";
import { collection, job, json, mockApi, newQueryClient, problem, user, workspace, WS } from "@/test/api-mock";
import { WorkspacePicker } from "./workspace-picker";
import { WorkspaceSwitcher } from "./workspace-switcher";

const replace = vi.fn();
const push = vi.fn();
let params: Record<string, string> = {};
let path = "/w";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  usePathname: () => path,
  useParams: () => params,
  useSearchParams: () => new URLSearchParams(),
}));

const OTHER = "99999999-9999-4999-8999-999999999999";
const acme = workspace() as unknown as Workspace;
const globex = workspace({ id: OTHER, name: "Globex", plan: "free", role: "member" }) as unknown as Workspace;

function app(ui: React.ReactElement) {
  const client = newQueryClient();
  return render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <TooltipProvider>{ui}</TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  replace.mockClear();
  push.mockClear();
  params = {};
  path = "/w";
  tokenStore.clear();
});

function signedIn(extra: Record<string, () => unknown> = {}) {
  tokenStore.set("saved", 3600);
  return mockApi({
    "GET /v1/auth/me": () => user(),
    "GET /v1/workspaces": () => ({ items: [acme], total: 1 }),
    "GET /v1/workspaces/:ws/collections": () => ({ items: [collection()], total: 1 }),
    "GET /v1/workspaces/:ws/jobs": () => ({ items: [], total: 0 }),
    "GET /v1/workspaces/:ws/runs": () => ({ items: [], total: 0 }),
    ...extra,
  });
}

describe("WorkspaceSwitcher", () => {
  function setup(over: { collapsed?: boolean } = {}) {
    const onSelect = vi.fn();
    mockApi({ "POST /v1/workspaces": () => json(workspace({ id: "new-ws", name: "Initech" }), 201) });
    const utils = app(<WorkspaceSwitcher workspaces={[acme, globex]} current={acme} onSelect={onSelect} {...over} />);
    return { onSelect, ...utils };
  }

  it("shows the current workspace and your role", () => {
    setup();
    expect(screen.getByRole("button", { name: /Workspace: Acme Support/ })).toHaveTextContent("owner");
  });

  it("lists every workspace, marks the current one, and switches", async () => {
    const { onSelect } = setup();
    await userEvent.click(screen.getByRole("button", { name: /Switch workspace/ }));
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining("Acme Support"), expect.stringContaining("Globex"), "New workspace"]);
    expect(within(items[0]!).getByLabelText("Current workspace")).not.toHaveClass("invisible");
    expect(within(items[1]!).getByLabelText("Current workspace")).toHaveClass("invisible");
    await userEvent.click(items[1]!);
    expect(onSelect).toHaveBeenCalledWith(OTHER);
  });

  it("does nothing when you pick the workspace you are already in", async () => {
    const { onSelect } = setup();
    await userEvent.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await userEvent.click((await screen.findAllByRole("menuitem"))[0]!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("creates a new workspace and goes to it", async () => {
    const { onSelect } = setup();
    await userEvent.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /New workspace/ }));
    const dialog = await screen.findByRole("dialog", { name: "New workspace" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Create workspace" }));
    expect(await within(dialog).findByText("Give it a name.")).toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText("Workspace name"), "Initech");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create workspace" }));
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith("new-ws"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the dialog open with the reason when creating fails", async () => {
    setup();
    mockApi({ "POST /v1/workspaces": () => problem(409, "That workspace name is taken") });
    await userEvent.click(screen.getByRole("button", { name: /Switch workspace/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /New workspace/ }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Workspace name"), "Acme");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create workspace" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("That workspace name is taken");
  });

  it("collapses to one button that still names the workspace", () => {
    setup({ collapsed: true });
    expect(screen.getByRole("button", { name: "Workspace: Acme Support" })).toBeInTheDocument();
    expect(screen.queryByText("owner")).toBeNull();
  });
});

describe("WorkspacePicker", () => {
  it("opens the workspace you were in", async () => {
    window.localStorage.setItem("atlas.workspace", OTHER);
    signedIn({ "GET /v1/workspaces": () => ({ items: [acme, globex], total: 2 }) });
    app(<WorkspacePicker />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/w/${OTHER}`));
  });

  it("opens the only workspace there is", async () => {
    signedIn();
    app(<WorkspacePicker />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/w/${WS}`));
  });

  it("asks when there are several and no history", async () => {
    signedIn({ "GET /v1/workspaces": () => ({ items: [acme, globex], total: 2 }) });
    app(<WorkspacePicker />);
    expect(await screen.findByRole("heading", { name: "Choose a workspace" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Globex/ }));
    expect(push).toHaveBeenCalledWith(`/w/${OTHER}`);
    expect(replace).not.toHaveBeenCalledWith(expect.stringMatching(/^\/w\//));
  });

  it("forgets a remembered workspace that is gone and asks instead", async () => {
    window.localStorage.setItem("atlas.workspace", "deleted-one");
    signedIn({ "GET /v1/workspaces": () => ({ items: [acme, globex], total: 2 }) });
    app(<WorkspacePicker />);
    expect(await screen.findByRole("heading", { name: "Choose a workspace" })).toBeInTheDocument();
  });

  it("helps you make your first workspace", async () => {
    const api = signedIn({
      "GET /v1/workspaces": () => ({ items: [], total: 0 }),
      "POST /v1/workspaces": () => json(workspace({ id: "first" }), 201),
    });
    app(<WorkspacePicker />);
    expect(await screen.findByRole("heading", { name: /Welcome, Ada/ })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Workspace name"), "Acme");
    await userEvent.click(screen.getByRole("button", { name: /Create workspace and start/ }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w/first"));
    expect(api.called("POST", "/v1/workspaces")[0]!.body).toEqual({ name: "Acme" });
  });

  it("explains a failure and can try again", async () => {
    let fail = true;
    signedIn({ "GET /v1/workspaces": () => (fail ? problem(500, "down") : { items: [acme, globex], total: 2 }) as never });
    app(<WorkspacePicker />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't load your workspaces");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("heading", { name: "Choose a workspace" })).toBeInTheDocument();
  });

  it("lets you log out from here", async () => {
    signedIn({ "GET /v1/workspaces": () => ({ items: [acme, globex], total: 2 }) });
    app(<WorkspacePicker />);
    await userEvent.click(await screen.findByRole("button", { name: /Log out/ }));
    expect(tokenStore.get()).toBeNull();
    expect(replace).toHaveBeenCalledWith("/login");
  });
});

describe("AppFrame", () => {
  it("sends a signed-out visitor to sign in, remembering the page", async () => {
    mockApi({});
    path = `/w/${WS}/tasks`;
    params = { workspaceId: WS };
    app(
      <AppFrame>
        <p>secret page</p>
      </AppFrame>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/login?next=${encodeURIComponent(`/w/${WS}/tasks`)}`));
    expect(screen.queryByText("secret page")).toBeNull();
  });

  it("frames a workspace page with the sidebar, the projects and the breadcrumbs", async () => {
    signedIn();
    path = `/w/${WS}/projects/33333333-3333-4333-8333-333333333333`;
    params = { workspaceId: WS, collectionId: "33333333-3333-4333-8333-333333333333" };
    app(
      <AppFrame>
        <p>project page</p>
      </AppFrame>,
    );
    expect(await screen.findByText("project page")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(await within(nav).findByRole("link", { name: "Handbook" })).toHaveAttribute("aria-current", "page");
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByText("Handbook")).toHaveAttribute("aria-current", "page");
    expect(within(crumbs).getByRole("link", { name: "Workspace" })).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(window.localStorage.getItem("atlas.workspace")).toBe(WS);
  });

  it("shows the plan of the workspace you are in", async () => {
    signedIn();
    path = `/w/${WS}`;
    params = { workspaceId: WS };
    app(<AppFrame>x</AppFrame>);
    expect(await screen.findByText("pro")).toBeInTheDocument();
  });

  it("raises the red dot on Tasks while a document is being processed", async () => {
    signedIn({ "GET /v1/workspaces/:ws/jobs": () => ({ items: [job({ state: "embedding", finished_at: null })], total: 1 }) });
    path = `/w/${WS}`;
    params = { workspaceId: WS };
    app(<AppFrame>x</AppFrame>);
    const tasks = await screen.findByRole("link", { name: /Tasks/ });
    await waitFor(() => expect(within(tasks).getByRole("img", { name: "Needs attention" })).toBeInTheDocument());
  });

  it("says so, and offers a way out, for a workspace that does not exist or is not yours", async () => {
    signedIn();
    path = "/w/nope";
    params = { workspaceId: "nope" };
    app(<AppFrame>x</AppFrame>);
    expect(await screen.findByRole("alert")).toHaveTextContent("doesn't exist, or you don't have access");
    await userEvent.click(screen.getByRole("button", { name: "Choose another workspace" }));
    expect(replace).toHaveBeenCalledWith("/w");
  });

  it("explains an engine failure and retries", async () => {
    let fail = true;
    signedIn({ "GET /v1/workspaces": () => (fail ? problem(500, "boom") : { items: [acme], total: 1 }) as never });
    path = `/w/${WS}`;
    params = { workspaceId: WS };
    app(<AppFrame>the page</AppFrame>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't open this workspace");
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByText("the page")).toBeInTheDocument();
  });

  it("leaves the workspace chooser without a shell", async () => {
    signedIn();
    path = "/w";
    params = {};
    app(
      <AppFrame>
        <p>chooser</p>
      </AppFrame>,
    );
    expect(await screen.findByText("chooser")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
  });
});

