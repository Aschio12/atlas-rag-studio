"use client";

import { CalendarDays, FolderPlus, MoreHorizontal, Network, Plus, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { ProjectIcon } from "@/components/workspace/project-icon";
import type { Collection } from "@/lib/api/types";
import { formatDate, plural } from "@/lib/format";
import { STRATEGY_LABEL, type Strategy } from "@/lib/templates";

/** The workspace's projects as rows: icon, name, created date and tag chips, with a menu (7.6). */
export function ProjectList({
  workspaceId,
  projects,
  loading,
  error,
  onRetry,
  onNew,
  onDelete,
}: {
  workspaceId: string;
  projects: Collection[] | undefined;
  loading: boolean;
  error?: { message: string; detail?: string } | null;
  onRetry: () => void;
  onNew: () => void;
  onDelete: (project: Collection) => void;
}) {
  const [filter, setFilter] = useState("");

  if (loading) {
    return (
      <LoadingRegion label="Loading projects" className="flex flex-col gap-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4 rounded-lg border border-border bg-surface p-4">
            <Skeleton className="size-11 rounded-lg" />
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="ml-auto h-6 w-24 rounded-full" />
          </div>
        ))}
      </LoadingRegion>
    );
  }
  if (error) return <ErrorState title="Can't load projects" message={error.message} detail={error.detail} onRetry={onRetry} />;
  if (!projects || projects.length === 0) {
    return (
      <EmptyState
        icon={<FolderPlus className="size-6" aria-hidden />}
        title="No projects yet"
        description="Create a project, then add documents to it."
        action={
          <Button variant="accent" onClick={onNew}>
            <Plus className="size-4" aria-hidden /> New project
          </Button>
        }
      />
    );
  }
  const shown = projects.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="flex flex-col gap-3">
      {projects.length > 5 ? (
        <label className="relative max-w-xs">
          <span className="sr-only">Filter projects</span>
          <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter projects" className="pl-9" />
        </label>
      ) : null}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No project is called “{filter}”.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((p) => {
            const graph = (p.graph as { enabled?: boolean } | undefined)?.enabled;
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface pr-2 shadow-card transition-colors hover:border-border-strong">
                <Link
                  href={`/w/${workspaceId}/projects/${p.id}`}
                  className="flex min-w-0 flex-1 items-center gap-4 rounded-lg p-4 focus-visible:outline-offset-[-2px]"
                >
                  <ProjectIcon name={p.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-medium">{p.name}</span>
                    {p.description ? <span className="block truncate text-sm text-muted">{p.description}</span> : null}
                  </span>
                  <span className="hidden flex-wrap items-center justify-end gap-2 sm:flex">
                    <Badge tone="info">
                      <CalendarDays aria-hidden className="size-3" /> {formatDate(p.created_at)}
                    </Badge>
                    <Badge>{plural(p.document_count, "file")}</Badge>
                    <Badge tone="outline">{STRATEGY_LABEL[p.chunking_strategy as Strategy] ?? p.chunking_strategy}</Badge>
                    {graph ? (
                      <Badge tone="violet">
                        <Network aria-hidden className="size-3" /> Graph
                      </Badge>
                    ) : null}
                  </span>
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`}>
                      <MoreHorizontal aria-hidden className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link href={`/w/${workspaceId}/projects/${p.id}`}>Open</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem tone="danger" onSelect={() => onDelete(p)}>
                      <Trash2 aria-hidden className="size-4" /> Delete…
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
