import { Bot, Brain, CalendarDays, Code2, Gauge, FolderKanban, Home, ListChecks, MessageSquareText, type LucideIcon } from "lucide-react";

export type NavItem = {
  key: "home" | "chat" | "projects" | "agents" | "memory" | "usage" | "developers" | "tasks" | "calendar";
  label: string;
  href: string;
  icon: LucideIcon;
  /** Is this item the current page? `tab` is the `?tab=` value of the workspace hub, if any. */
  isActive: (pathname: string, tab: string | null) => boolean;
};

/** The sidebar's pages for one workspace (Home, Chat, Projects, Agents, Tasks, Calendar). */
export function navItems(workspaceId: string): NavItem[] {
  const base = `/w/${workspaceId}`;
  const hub = `${base}/projects`;
  const onHub = (p: string) => p === hub || p.startsWith(`${hub}/`);
  return [
    { key: "home", label: "Home", href: base, icon: Home, isActive: (p) => p === base },
    { key: "chat", label: "Chat", href: `${base}/chat`, icon: MessageSquareText, isActive: (p) => p === `${base}/chat` },
    {
      key: "projects",
      label: "Projects",
      href: hub,
      icon: FolderKanban,
      isActive: (p, tab) => onHub(p) && !(p === hub && tab === "agents"),
    },
    {
      key: "agents",
      label: "Agents",
      href: `${hub}?tab=agents`,
      icon: Bot,
      isActive: (p, tab) => (p === hub && tab === "agents") || p.startsWith(`${base}/agents/`),
    },
    { key: "memory", label: "Memory", href: `${base}/memory`, icon: Brain, isActive: (p) => p === `${base}/memory` },
    { key: "tasks", label: "Tasks", href: `${base}/tasks`, icon: ListChecks, isActive: (p) => p === `${base}/tasks` },
    {
      key: "calendar",
      label: "Calendar",
      href: `${base}/calendar`,
      icon: CalendarDays,
      isActive: (p) => p === `${base}/calendar`,
    },
    { key: "usage", label: "Usage", href: `${base}/usage`, icon: Gauge, isActive: (p) => p === `${base}/usage` },
    { key: "developers", label: "Developers", href: `${base}/developers`, icon: Code2, isActive: (p) => p === `${base}/developers` },
  ];
}

export type Crumb = { label: string; href?: string };

/** The breadcrumb trail for a path inside a workspace. Names come from the caller (cached data). */
export function breadcrumbsFor(
  pathname: string,
  names: { workspace?: string; project?: string },
): Crumb[] {
  const match = pathname.match(/^\/w\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?/);
  if (!match) return [{ label: "Home", href: "/" }];
  const [, id, section, child] = match as unknown as [string, string, string | undefined, string | undefined];
  const home = { label: names.workspace ?? "Workspace", href: `/w/${id}` };
  const trail: Crumb[] = [{ label: "Home", href: `/w/${id}` }];
  switch (section) {
    case undefined:
      return [{ label: names.workspace ?? "Home" }];
    case "projects":
      trail.push(child ? { label: "Workspace", href: `/w/${id}/projects` } : { label: "Workspace" });
      if (child) trail.push({ label: names.project ?? "Project" });
      return trail;
    case "chat":
      return [...trail, { label: "Chat" }];
    case "agents":
      return [...trail, { label: "Agents", href: `/w/${id}/projects?tab=agents` }, { label: child === "new" ? "New agent" : "Agent" }];
    case "runs":
      return [...trail, { label: "Run" }];
    case "memory":
      return [...trail, { label: "Memory" }];
    case "usage":
      return [...trail, { label: "Usage" }];
    case "developers":
      return [...trail, { label: "Developers" }];
    case "tasks":
      return [...trail, { label: "Tasks" }];
    case "calendar":
      return [...trail, { label: "Calendar" }];
    default:
      return [home, { label: section }];
  }
}
