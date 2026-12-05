import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "./app-shell";
import { Breadcrumbs } from "./breadcrumbs";
import { Sidebar } from "./sidebar";
import { UserCard } from "./user-card";

const PROJECTS = [
  { id: "c1", name: "Handbook" },
  { id: "c2", name: "Contracts" },
];

function sidebarProps(over: Partial<React.ComponentProps<typeof Sidebar>> = {}) {
  return {
    workspaceId: "ws-1",
    pathname: "/w/ws-1",
    tab: null,
    collapsed: false,
    projects: PROJECTS,
    tasksAttention: false,
    workspaceSwitcher: <button>Acme Support</button>,
    user: { name: "Ada Lovelace", email: "ada@example.com" },
    plan: "pro",
    onLogout: () => {},
    ...over,
  };
}

function wrap(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <TooltipProvider>{ui}</TooltipProvider>
    </ThemeProvider>,
  );
}

describe("Sidebar", () => {
  it("has the five pages, the workspace switcher and the current page marked", () => {
    wrap(<Sidebar {...sidebarProps()} />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((l) => l.textContent?.trim())).toEqual([
      "Home",
      "Chat",
      "Projects",
      "Handbook",
      "Contracts",
      "Agents",
      "Memory",
      "Tasks",
      "Calendar",
      "Usage",
      "Developers",
    ]);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tasks" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "Acme Support" })).toBeInTheDocument();
  });

  it("highlights the project being viewed", () => {
    wrap(<Sidebar {...sidebarProps({ pathname: "/w/ws-1/projects/c2" })} />);
    expect(screen.getByRole("link", { name: "Contracts" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");
  });

  it("shows the Agents tab of the hub as the active page", () => {
    wrap(<Sidebar {...sidebarProps({ pathname: "/w/ws-1/projects", tab: "agents" })} />);
    expect(screen.getByRole("link", { name: "Agents" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Projects" })).not.toHaveAttribute("aria-current");
  });

  it("folds the project list away and back", async () => {
    const user = userEvent.setup();
    wrap(<Sidebar {...sidebarProps()} />);
    await user.click(screen.getByRole("button", { name: "Hide projects" }));
    expect(screen.queryByRole("link", { name: "Handbook" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show projects" }));
    expect(screen.getByRole("link", { name: "Handbook" })).toBeInTheDocument();
  });

  it("shows a red dot on Tasks only when something needs attention", () => {
    const { rerender } = wrap(<Sidebar {...sidebarProps()} />);
    expect(screen.queryByRole("img", { name: "Needs attention" })).toBeNull();
    rerender(
      <ThemeProvider>
        <TooltipProvider>
          <Sidebar {...sidebarProps({ tasksAttention: true })} />
        </TooltipProvider>
      </ThemeProvider>,
    );
    expect(within(screen.getByRole("link", { name: /Tasks/ })).getByRole("img", { name: "Needs attention" })).toBeInTheDocument();
  });

  it("as an icon rail keeps every page reachable by name and hides the labels and the project list", () => {
    wrap(<Sidebar {...sidebarProps({ collapsed: true })} />);
    for (const name of ["Home", "Chat", "Projects", "Agents", "Memory", "Tasks", "Calendar", "Usage", "Developers"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.queryByText("Handbook")).toBeNull();
    expect(screen.queryByText("Documentation")).toBeNull();
  });

  it("lets the workspace picker adapt to the rail", () => {
    const picker = (collapsed: boolean) => <button>{collapsed ? "rail picker" : "wide picker"}</button>;
    const { unmount } = wrap(<Sidebar {...sidebarProps({ workspaceSwitcher: picker })} />);
    expect(screen.getByRole("button", { name: "wide picker" })).toBeInTheDocument();
    unmount();
    wrap(<Sidebar {...sidebarProps({ collapsed: true, workspaceSwitcher: picker })} />);
    expect(screen.getByRole("button", { name: "rail picker" })).toBeInTheDocument();
  });

  it("calls the toggle and describes the state it will leave", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    const { unmount } = wrap(<Sidebar {...sidebarProps({ onToggleCollapsed: onToggle })} />);
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onToggle).toHaveBeenCalledOnce();
    unmount();
    wrap(<Sidebar {...sidebarProps({ collapsed: true, onToggleCollapsed: onToggle })} />);
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
  });

  it("tells the shell about navigation so a drawer can close", async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    wrap(<Sidebar {...sidebarProps({ onNavigate })} />);
    await user.click(screen.getByRole("link", { name: "Calendar" }));
    expect(onNavigate).toHaveBeenCalled();
  });
});

describe("UserCard", () => {
  it("shows the name, email and plan, and logs out", async () => {
    const onLogout = vi.fn();
    wrap(<UserCard name="Ada Lovelace" email="ada@example.com" plan="pro" onLogout={onLogout} />);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByText("pro")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it("falls back to the email when there is no display name", () => {
    wrap(<UserCard name="" email="ada@example.com" plan="free" onLogout={() => {}} />);
    expect(screen.getAllByText("ada@example.com").length).toBeGreaterThan(0);
  });

  it("collapses to an avatar and a log-out button", async () => {
    const onLogout = vi.fn();
    wrap(<UserCard name="Ada Lovelace" email="ada@example.com" plan="pro" collapsed onLogout={onLogout} />);
    expect(screen.queryByText("ada@example.com")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalledOnce();
  });
});

describe("Breadcrumbs", () => {
  it("links every step but the last, which is the current page", () => {
    render(<Breadcrumbs items={[{ label: "Home", href: "/w/1" }, { label: "Workspace", href: "/w/1/projects" }, { label: "Handbook" }]} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/w/1", "/w/1/projects"]);
    expect(within(nav).getByText("Handbook")).toHaveAttribute("aria-current", "page");
  });
});

describe("AppShell", () => {
  const shell = (children = <p>Page body</p>) => (
    <ThemeProvider>
      <TooltipProvider>
        <AppShell {...sidebarProps()} crumbs={[{ label: "Home" }]}>
          {children}
        </AppShell>
      </TooltipProvider>
    </ThemeProvider>
  );

  it("frames the page with a sidebar, breadcrumbs and a main region", () => {
    render(shell());
    expect(screen.getByRole("complementary", { name: "Sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("Page body");
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeInTheDocument();
  });

  it("remembers that the sidebar was collapsed", async () => {
    const user = userEvent.setup();
    const { unmount } = render(shell());
    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(window.localStorage.getItem("atlas.sidebar")).toBe("collapsed");
    unmount();
    render(shell());
    expect(await screen.findByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("opens the navigation as a drawer on small screens", async () => {
    const user = userEvent.setup();
    render(shell());
    await user.click(screen.getByRole("button", { name: "Open navigation" }));
    const dialog = await screen.findByRole("dialog", { name: "Navigation" });
    await user.click(within(dialog).getByRole("link", { name: "Tasks" }));
    expect(screen.queryByRole("dialog")).toBeNull(); // navigating closes it
  });
});
