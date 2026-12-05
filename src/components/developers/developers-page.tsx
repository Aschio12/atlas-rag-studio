"use client";

import { Lock } from "lucide-react";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { useWorkspaces } from "@/lib/api/hooks";
import { ApiKeys } from "./api-keys";
import { WidgetSites } from "./widget-sites";

/** Connecting other things to a workspace: programs (API keys, MCP) and websites (the widget). */
export function DevelopersPage({ workspaceId }: { workspaceId: string }) {
  const workspaces = useWorkspaces();
  const role = workspaces.data?.find((w) => w.id === workspaceId)?.role;
  if (workspaces.isPending) {
    return <LoadingRegion label="Loading" className="flex flex-col gap-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-40" /></LoadingRegion>;
  }
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-8">
      <PageHeader title="Developers" description="Connect programs and websites to this workspace." />
      {role === "owner" || role === "admin" ? (
        <>
          <ApiKeys workspaceId={workspaceId} />
          <WidgetSites workspaceId={workspaceId} />
        </>
      ) : (
        <EmptyState icon={<Lock aria-hidden className="size-6" />} title="For admins" description="Only workspace admins can manage API keys and the chat widget." />
      )}
    </div>
  );
}
