"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { LogoMark } from "@/components/brand-logo";
import { RouteSplash } from "@/components/route-splash";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/states";
import { CreateWorkspaceForm } from "@/components/workspace/create-workspace-form";
import { describe } from "@/lib/api/errors";
import { useWorkspaces } from "@/lib/api/hooks";
import { useAuth } from "@/lib/auth";
import { lastWorkspace } from "@/lib/last-workspace";

/**
 * /w: lands you in a workspace. If you were in one before, or you only have one, it opens at once;
 * with several it asks; with none it helps you make your first.
 */
export function WorkspacePicker() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const workspaces = useWorkspaces();
  const items = workspaces.data;

  const target = (() => {
    if (!items || items.length === 0) return null;
    const last = lastWorkspace();
    return items.find((w) => w.id === last)?.id ?? (items.length === 1 ? items[0]!.id : null);
  })();

  useEffect(() => {
    if (target) router.replace(`/w/${target}`);
  }, [target, router]);

  if (workspaces.isPending || target) return <RouteSplash label="Opening your workspace" />;

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-8 px-5 py-12">
      <header className="flex items-center justify-between">
        <span className="flex items-center gap-2.5 text-primary">
          <LogoMark />
          <span className="text-lg font-semibold tracking-tight text-text">Atlas Studio</span>
        </span>
        <Button variant="ghost" size="sm" onClick={logout}>
          Log out{user ? ` (${user.email})` : ""}
        </Button>
      </header>

      {workspaces.isError ? (
        <ErrorState
          title="Can't load your workspaces"
          message={describe(workspaces.error).message}
          detail={describe(workspaces.error).detail}
          onRetry={() => workspaces.refetch()}
          retrying={workspaces.isFetching}
        />
      ) : items && items.length === 0 ? (
        <Card className="p-6 sm:p-8">
          <div className="mb-6 flex flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Welcome{user?.display_name ? `, ${user.display_name.split(" ")[0]}` : ""}</h1>
            <p className="text-sm text-muted">A workspace is where your projects, documents and answers live. Make your first one to begin.</p>
          </div>
          <CreateWorkspaceForm onCreated={(w) => router.replace(`/w/${w.id}`)} submitLabel="Create workspace and start" />
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Choose a workspace</h1>
            <p className="text-sm text-muted">You belong to {items?.length} of them.</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {items?.map((w) => (
              <li key={w.id}>
                <Card interactive className="h-full">
                  <button
                    type="button"
                    onClick={() => router.push(`/w/${w.id}`)}
                    className="flex h-full w-full items-center gap-3 rounded-lg p-4 text-left"
                  >
                    <Avatar name={w.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{w.name}</span>
                      <span className="block text-xs text-muted capitalize">{w.role}</span>
                    </span>
                    <Badge tone={w.plan === "free" ? "neutral" : "violet"} className="uppercase">
                      {w.plan}
                    </Badge>
                    <ArrowRight aria-hidden className="size-4 text-faint" />
                  </button>
                </Card>
              </li>
            ))}
          </ul>
          <details className="rounded-lg border border-border bg-surface p-4">
            <summary className="cursor-pointer text-sm font-medium">Create another workspace</summary>
            <div className="mt-4">
              <CreateWorkspaceForm onCreated={(w) => router.push(`/w/${w.id}`)} />
            </div>
          </details>
        </>
      )}
    </main>
  );
}
