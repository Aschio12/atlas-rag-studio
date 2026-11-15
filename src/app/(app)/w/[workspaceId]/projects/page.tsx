import type { Metadata } from "next";
import { Suspense } from "react";
import { WorkspaceHub } from "@/components/workspace/workspace-hub";

export const metadata: Metadata = { title: "Workspace" };

export default async function ProjectsPage({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return (
    <Suspense>
      <WorkspaceHub workspaceId={workspaceId} />
    </Suspense>
  );
}
