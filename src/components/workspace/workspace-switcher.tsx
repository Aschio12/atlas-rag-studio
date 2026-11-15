"use client";

import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/tooltip";
import type { Workspace } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { CreateWorkspaceForm } from "./create-workspace-form";

/** Which workspace you are in, a list to switch, and a way to make another (7.4). */
export function WorkspaceSwitcher({
  workspaces,
  current,
  collapsed,
  onSelect,
}: {
  workspaces: Workspace[];
  current: Workspace;
  collapsed?: boolean;
  onSelect: (workspaceId: string) => void;
}) {
  const [creating, setCreating] = useState(false);

  const trigger = collapsed ? (
    <Tooltip label={current.name}>
      <button
        type="button"
        aria-label={`Workspace: ${current.name}`}
        className="mx-auto grid size-11 place-items-center rounded-lg bg-shell-raised transition-colors hover:bg-shell-active"
      >
        <Avatar name={current.name} size="sm" />
      </button>
    </Tooltip>
  ) : (
    <button
      type="button"
      aria-label={`Workspace: ${current.name}. Switch workspace`}
      className="flex w-full items-center gap-3 rounded-lg bg-shell-raised px-3 py-2.5 text-left transition-colors hover:bg-shell-active"
    >
      <Avatar name={current.name} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-shell-text">{current.name}</span>
        <span className="block truncate text-xs text-shell-muted capitalize">{current.role}</span>
      </span>
      <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-shell-muted" />
    </button>
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Your workspaces</DropdownMenuLabel>
          {workspaces.map((w) => (
            <DropdownMenuItem key={w.id} onSelect={() => w.id !== current.id && onSelect(w.id)} className="gap-3">
              <Avatar name={w.name} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{w.name}</span>
                <span className="block text-xs text-muted capitalize">{w.role}</span>
              </span>
              <Badge tone={w.plan === "free" ? "neutral" : "violet"} className="uppercase">
                {w.plan}
              </Badge>
              <Check aria-label="Current workspace" className={cn("size-4 text-primary", w.id !== current.id && "invisible")} />
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)} className="gap-3 font-medium">
            <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-primary-soft-ink">
              <Plus aria-hidden className="size-4" />
            </span>
            New workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent title="New workspace" description="A workspace keeps its own projects, people and answers apart.">
          <CreateWorkspaceForm
            onCancel={() => setCreating(false)}
            onCreated={(w) => {
              setCreating(false);
              onSelect(w.id);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
