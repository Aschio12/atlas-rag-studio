import type { Metadata } from "next";
import { DevelopersPage } from "@/components/developers/developers-page";

export const metadata: Metadata = { title: "Developers" };

export default async function Page({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return <DevelopersPage workspaceId={workspaceId} />;
}
