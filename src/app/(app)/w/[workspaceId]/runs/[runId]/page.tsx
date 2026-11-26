import type { Metadata } from "next";
import { RunTranscript } from "@/components/teams/run-transcript";

export const metadata: Metadata = { title: "Run" };

export default async function Run({ params }: { params: Promise<{ workspaceId: string; runId: string }> }) {
  const { workspaceId, runId } = await params;
  return <RunTranscript workspaceId={workspaceId} runId={runId} />;
}
