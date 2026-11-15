import type { Metadata } from "next";
import { WorkspacePicker } from "@/components/workspace/workspace-picker";

export const metadata: Metadata = { title: "Workspaces" };

export default function WorkspacesPage() {
  return <WorkspacePicker />;
}
