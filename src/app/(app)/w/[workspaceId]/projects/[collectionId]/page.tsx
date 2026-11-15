import type { Metadata } from "next";
import { ProjectPage } from "@/components/workspace/project-page";

export const metadata: Metadata = { title: "Project" };

export default async function Project({ params }: { params: Promise<{ workspaceId: string; collectionId: string }> }) {
  const { workspaceId, collectionId } = await params;
  return <ProjectPage workspaceId={workspaceId} collectionId={collectionId} />;
}
