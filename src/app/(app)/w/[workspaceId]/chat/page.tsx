import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatPage } from "@/components/chat/chat-page";

export const metadata: Metadata = { title: "Chat" };

export default async function Chat({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  // useSearchParams needs a Suspense boundary for the page to be prerendered
  return (
    <Suspense>
      <ChatPage workspaceId={workspaceId} />
    </Suspense>
  );
}
