import type { Metadata } from "next";
import { AgentBuilder } from "@/components/agents/agent-builder";

export const metadata: Metadata = { title: "New agent" };

export default async function NewAgent({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return <AgentBuilder workspaceId={workspaceId} agentId={null} />;
}
