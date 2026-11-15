"use client";

import { ChevronDown, ChevronsLeft, ChevronsRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Logo, LogoMark } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { navItems, type NavItem } from "./nav";
import { UserCard } from "./user-card";

export type SidebarProject = { id: string; name: string };

type SidebarProps = {
  workspaceId: string;
  pathname: string;
  tab: string | null;
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  /** Called after any navigation, so a mobile drawer can close itself. */
  onNavigate?: () => void;
  projects: SidebarProject[];
  /** Show the red dot on Tasks: something is being processed or has failed. */
  tasksAttention: boolean;
  /** The workspace picker; a function so it can adapt to the collapsed rail. */
  workspaceSwitcher: React.ReactNode | ((collapsed: boolean) => React.ReactNode);
  user: { name: string; email: string };
  plan: string;
  onLogout: () => void;
  docsUrl?: string;
};

const LINK =
  "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors";

export function Sidebar(props: SidebarProps) {
  const { workspaceId, pathname, tab, collapsed, projects, tasksAttention } = props;
  const items = navItems(workspaceId);
  const [open, setOpen] = useState(true);

  const link = (item: NavItem) => {
    const active = item.isActive(pathname, tab);
    const Icon = item.icon;
    const anchor = (
      <Link
        href={item.href}
        onClick={props.onNavigate}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={cn(
          LINK,
          collapsed && "size-11 justify-center p-0",
          active
            ? "bg-shell-active text-shell-text"
            : "text-shell-muted hover:bg-shell-raised hover:text-shell-text",
        )}
      >
        <span className="relative grid shrink-0 place-items-center">
          <Icon aria-hidden className={cn("size-5", active && "text-accent")} />
          {item.key === "tasks" && tasksAttention ? (
            <span
              aria-label="Needs attention"
              role="img"
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-danger ring-2 ring-shell"
            />
          ) : null}
        </span>
        {collapsed ? null : <span className="flex-1">{item.label}</span>}
        {!collapsed && item.key === "projects" && projects.length > 0 ? (
          <button
            type="button"
            aria-label={open ? "Hide projects" : "Show projects"}
            aria-expanded={open}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen((v) => !v);
            }}
            className="grid size-6 place-items-center rounded text-shell-muted hover:text-shell-text"
          >
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", !open && "-rotate-90")} />
          </button>
        ) : null}
      </Link>
    );
    return collapsed ? (
      <Tooltip label={item.label}>{anchor}</Tooltip>
    ) : (
      anchor
    );
  };

  return (
    <div
      className={cn(
        "flex h-full flex-col gap-4 bg-shell py-4 text-shell-text",
        collapsed ? "w-[76px] items-center px-2" : "w-[272px] px-3",
      )}
    >
      <div className={cn("flex items-center", collapsed ? "flex-col gap-3" : "justify-between px-2")}>
        <Link href={`/w/${workspaceId}`} aria-label="Atlas Studio home" onClick={props.onNavigate}>
          {collapsed ? <LogoMark className="text-shell-text" /> : <Logo />}
        </Link>
        {props.onToggleCollapsed ? (
          <button
            type="button"
            onClick={props.onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="grid size-7 place-items-center rounded-md bg-shell-raised text-shell-muted transition-colors hover:text-shell-text"
          >
            {collapsed ? <ChevronsRight className="size-4" aria-hidden /> : <ChevronsLeft className="size-4" aria-hidden />}
          </button>
        ) : null}
      </div>

      <div className={cn(collapsed && "w-full")}>
        {typeof props.workspaceSwitcher === "function"
          ? props.workspaceSwitcher(collapsed)
          : props.workspaceSwitcher}
      </div>

      <nav aria-label="Main" className={cn("flex flex-col gap-1", collapsed && "items-center")}>
        {items.map((item) => (
          <div key={item.key} className="flex flex-col gap-0.5">
            {link(item)}
            {!collapsed && item.key === "projects" && open && projects.length > 0 ? (
              <ul className="ml-[1.4rem] flex flex-col border-l border-shell-border pl-3">
                {projects.slice(0, 8).map((p) => {
                  const href = `/w/${workspaceId}/projects/${p.id}`;
                  const active = pathname === href;
                  return (
                    <li key={p.id}>
                      <Link
                        href={href}
                        onClick={props.onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "block truncate rounded-md px-2.5 py-1.5 text-[13px] transition-colors",
                          active ? "text-shell-text" : "text-shell-muted hover:text-shell-text",
                        )}
                      >
                        {p.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ))}
      </nav>

      <div className="mt-auto flex w-full flex-col gap-3">
        {collapsed ? null : (
          <ul className="flex flex-col gap-0.5 px-1 text-sm text-shell-muted">
            <li>
              <a
                href={props.docsUrl ?? "https://github.com/Aschio12/atlas-rag-engine#readme"}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:text-shell-text"
              >
                Documentation <ExternalLink aria-hidden className="size-3" />
              </a>
            </li>
          </ul>
        )}
        <UserCard
          name={props.user.name}
          email={props.user.email}
          plan={props.plan}
          collapsed={collapsed}
          onLogout={props.onLogout}
        />
        <div className={cn("flex", collapsed ? "justify-center" : "justify-between")}>
          {collapsed ? null : <span className="self-center px-1 text-xs text-shell-muted">Theme</span>}
          <ThemeToggle onShell />
        </div>
      </div>
    </div>
  );
}
