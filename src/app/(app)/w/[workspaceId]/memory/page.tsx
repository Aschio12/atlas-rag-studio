import type { Metadata } from "next";
import { MemoryPage } from "@/components/memory/memory-page";

export const metadata: Metadata = { title: "Memory" };

export default async function Memory({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return <MemoryPage workspaceId={workspaceId} />;
}
