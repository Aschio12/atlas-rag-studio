"use client";

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { RouteSplash } from "@/components/route-splash";
import { AppShell } from "@/components/shell/app-shell";
import { breadcrumbsFor } from "@/components/shell/nav";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher";
import { describe } from "@/lib/api/errors";
import { useCollections, useJobs, useRuns, useWorkspaces } from "@/lib/api/hooks";
import { useAuth, useRequireAuth } from "@/lib/auth";
import { needsAttention } from "@/lib/feed";
import { rememberWorkspace } from "@/lib/last-workspace";

/**
 * Everything after sign-in. It keeps signed-out visitors out, and inside a workspace wraps the page
 * in the shell: the sidebar, the breadcrumbs and the workspace switcher, fed by live data.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const status = useRequireAuth();
  const { workspaceId } = useParams<{ workspaceId?: string }>();
  if (status !== "authenticated") return <RouteSplash label="Checking your session" />;
  if (!workspaceId) return <>{children}</>; // /w: choosing a workspace happens before there is a shell
  return <WorkspaceFrame workspaceId={workspaceId}>{children}</WorkspaceFrame>;
}

function WorkspaceFrame({ workspaceId, children }: { workspaceId: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const { collectionId } = useParams<{ collectionId?: string }>();
  const { user, logout } = useAuth();
  const workspaces = useWorkspaces();
  const collections = useCollections(workspaceId);
  const jobs = useJobs(workspaceId, 20);
  const runs = useRuns(workspaceId, { limit: 10 });
  const current = workspaces.data?.find((w) => w.id === workspaceId);

  useEffect(() => {
    if (current) rememberWorkspace(current.id);
  }, [current]);

  if (workspaces.isPending) {
    return (
      <LoadingRegion label="Loading your workspace" className="mx-auto flex max-w-3xl flex-col gap-4 p-10">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </LoadingRegion>
    );
  }
  if (workspaces.isError || !current) {
    const { message, detail } = workspaces.isError
      ? describe(workspaces.error)
      : { message: "That workspace doesn't exist, or you don't have access to it.", detail: undefined };
    return (
      <div className="mx-auto max-w-xl p-10">
        <ErrorState
          title="Can't open this workspace"
          message={message}
          detail={detail}
          onRetry={workspaces.isError ? () => workspaces.refetch() : undefined}
          retrying={workspaces.isFetching}
        />
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => router.replace("/w")}>
            Choose another workspace
          </Button>
        </div>
      </div>
    );
  }

  const projects = collections.data ?? [];
  const project = projects.find((c) => c.id === collectionId);
  return (
    <AppShell
      workspaceId={workspaceId}
      pathname={pathname}
      tab={tab}
      projects={projects.map((c) => ({ id: c.id, name: c.name }))}
      tasksAttention={needsAttention({ jobs: jobs.data, runs: runs.data })}
      workspaceSwitcher={(collapsed) => (
        <WorkspaceSwitcher
          workspaces={workspaces.data ?? []}
          current={current}
          collapsed={collapsed}
          onSelect={(id) => router.push(`/w/${id}`)}
        />
      )}
      user={{ name: user?.display_name ?? "", email: user?.email ?? "" }}
      plan={current.plan}
      onLogout={logout}
      crumbs={breadcrumbsFor(pathname, { workspace: current.name, project: project?.name })}
    >
      {children}
    </AppShell>
  );
}
