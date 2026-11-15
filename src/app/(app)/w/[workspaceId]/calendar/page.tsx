import type { Metadata } from "next";
import { CalendarPage } from "@/components/tasks/calendar-page";

export const metadata: Metadata = { title: "Calendar" };

export default async function Calendar({ params }: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await params;
  return <CalendarPage workspaceId={workspaceId} />;
}
