import { describe, expect, it } from "vitest";
import { breadcrumbsFor, navItems } from "./nav";

const ID = "ws-1";
const items = Object.fromEntries(navItems(ID).map((i) => [i.key, i]));
const active = (path: string, tab: string | null = null) =>
  navItems(ID)
    .filter((i) => i.isActive(path, tab))
    .map((i) => i.key);

describe("navItems", () => {
  it("lists the nine pages of a workspace in order", () => {
    expect(navItems(ID).map((i) => i.label)).toEqual(["Home", "Chat", "Projects", "Agents", "Memory", "Tasks", "Calendar", "Usage", "Developers"]);
    expect(items.home!.href).toBe("/w/ws-1");
    expect(items.projects!.href).toBe("/w/ws-1/projects");
    expect(items.agents!.href).toBe("/w/ws-1/projects?tab=agents");
    expect(items.tasks!.href).toBe("/w/ws-1/tasks");
  });

  it("marks exactly one page active", () => {
    expect(active("/w/ws-1")).toEqual(["home"]);
    expect(active("/w/ws-1/projects")).toEqual(["projects"]);
    expect(active("/w/ws-1/projects", "teams")).toEqual(["projects"]);
    expect(active("/w/ws-1/projects", "agents")).toEqual(["agents"]);
    expect(active("/w/ws-1/projects/abc")).toEqual(["projects"]); // a project is still under Projects
    expect(active("/w/ws-1/chat")).toEqual(["chat"]);
    expect(active("/w/ws-1/tasks")).toEqual(["tasks"]);
    expect(active("/w/ws-1/calendar")).toEqual(["calendar"]);
  });

  it("marks nothing active for a path outside the workspace", () => {
    expect(active("/design")).toEqual([]);
    expect(active("/w/other")).toEqual([]);
  });

  it("does not mistake a prefix for a page", () => {
    expect(active("/w/ws-1/projectsX")).toEqual([]);
  });
});

describe("breadcrumbsFor", () => {
  it("is just the workspace on its home", () => {
    expect(breadcrumbsFor("/w/ws-1", { workspace: "Acme" })).toEqual([{ label: "Acme" }]);
    expect(breadcrumbsFor("/w/ws-1", {})).toEqual([{ label: "Home" }]);
  });

  it("links back home from the workspace page, then the project", () => {
    expect(breadcrumbsFor("/w/ws-1/projects", { workspace: "Acme" })).toEqual([
      { label: "Home", href: "/w/ws-1" },
      { label: "Workspace" },
    ]);
    expect(breadcrumbsFor("/w/ws-1/projects/c-9", { project: "Handbook" })).toEqual([
      { label: "Home", href: "/w/ws-1" },
      { label: "Workspace", href: "/w/ws-1/projects" },
      { label: "Handbook" },
    ]);
  });

  it("has a placeholder until the project's name is known", () => {
    expect(breadcrumbsFor("/w/ws-1/projects/c-9", {}).at(-1)).toEqual({ label: "Project" });
  });

  it("names the other pages", () => {
    expect(breadcrumbsFor("/w/ws-1/tasks", {}).at(-1)).toEqual({ label: "Tasks" });
    expect(breadcrumbsFor("/w/ws-1/calendar", {}).at(-1)).toEqual({ label: "Calendar" });
    expect(breadcrumbsFor("/w/ws-1/chat", {}).at(-1)).toEqual({ label: "Chat" });
  });

  it("copes with a path it does not know", () => {
    expect(breadcrumbsFor("/somewhere", {})).toEqual([{ label: "Home", href: "/" }]);
  });
});
