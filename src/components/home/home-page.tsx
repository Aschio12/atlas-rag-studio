"use client";

import { FolderPlus, Plus } from "lucide-react";
import { useState } from "react";
import { ActivityFeed } from "@/components/home/activity-feed";
import { CollectionCard } from "@/components/home/collection-card";
import { TemplateBanner } from "@/components/home/template-banner";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { NewProjectDialog } from "@/components/workspace/new-project-dialog";
import { describe } from "@/lib/api/errors";
import { useCollections, useEvalRuns, useJobs, useRuns } from "@/lib/api/hooks";
import { buildFeed } from "@/lib/feed";
import type { ProjectTemplate } from "@/lib/templates";
import { toast } from "@/components/ui/toaster";
import { useRouter } from "next/navigation";

export function HomePage({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const projects = useCollections(workspaceId);
  const jobs = useJobs(workspaceId, 15);
  const runs = useRuns(workspaceId, { limit: 8 });
  const evals = useEvalRuns(workspaceId, 5);
  const [dialog, setDialog] = useState<{ open: boolean; template?: ProjectTemplate }>({ open: false });

  const feed = buildFeed({ jobs: jobs.data, runs: runs.data, evals: evals.data });
  const feedError = jobs.isError ? describe(jobs.error) : runs.isError ? describe(runs.error) : null;
  const refreshing = jobs.isFetching || runs.isFetching || evals.isFetching;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-8">
        <header className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-semibold tracking-tight text-balance">What do you want to work on today?</h1>
            <p className="text-sm text-muted">Pick a project, or start a new one.</p>
          </div>
          <Button
            variant="accent"
            size="icon"
            aria-label="New project"
            className="shrink-0 rounded-full"
            onClick={() => setDialog({ open: true })}
          >
            <Plus aria-hidden className="size-5" />
          </Button>
        </header>

        {projects.isPending ? (
          <LoadingRegion label="Loading projects" className="grid gap-4 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
                <Skeleton className="size-11 rounded-lg" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </LoadingRegion>
        ) : projects.isError ? (
          <ErrorState
            title="Can't load your projects"
            message={describe(projects.error).message}
            detail={describe(projects.error).detail}
            onRetry={() => projects.refetch()}
            retrying={projects.isFetching}
          />
        ) : projects.data.length === 0 ? (
          <EmptyState
            icon={<FolderPlus className="size-6" aria-hidden />}
            title="No projects yet"
            description="A project holds documents you want to ask questions about. Create one, or begin from a template below."
            action={
              <Button variant="accent" onClick={() => setDialog({ open: true })}>
                <Plus aria-hidden className="size-4" /> New project
              </Button>
            }
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {projects.data.map((project) => (
              <li key={project.id}>
                <CollectionCard workspaceId={workspaceId} project={project} />
              </li>
            ))}
          </ul>
        )}

        <TemplateBanner onPick={(template) => setDialog({ open: true, template })} />
      </div>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <ActivityFeed
          items={feed}
          loading={jobs.isPending && runs.isPending}
          error={feedError}
          refreshing={refreshing}
          onRefresh={() => {
            void Promise.all([jobs.refetch(), runs.refetch(), evals.refetch()]);
          }}
          tasksHref={`/w/${workspaceId}/tasks`}
        />
      </div>

      <NewProjectDialog
        workspaceId={workspaceId}
        open={dialog.open}
        template={dialog.template}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        onCreated={(project) => {
          toast.success(`Created “${project.name}”`);
          router.push(`/w/${workspaceId}/projects/${project.id}`);
        }}
      />
    </div>
  );
}
