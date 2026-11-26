import type { Metadata } from "next";
import { AgentBuilder } from "@/components/agents/agent-builder";

export const metadata: Metadata = { title: "Agent" };

export default async function Agent({ params }: { params: Promise<{ workspaceId: string; agentId: string }> }) {
  const { workspaceId, agentId } = await params;
  return <AgentBuilder workspaceId={workspaceId} agentId={agentId} />;
}
