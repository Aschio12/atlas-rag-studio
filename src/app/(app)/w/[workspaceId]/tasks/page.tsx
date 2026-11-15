import type { Metadata } from "next";
import { TasksPage } from "@/components/tasks/tasks-page";

export const metadata: Metadata = { title: "Tasks" };

export default async function Tasks({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return <TasksPage workspaceId={workspaceId} />;
}
