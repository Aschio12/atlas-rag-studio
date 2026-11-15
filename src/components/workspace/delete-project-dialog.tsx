"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useDeleteCollection } from "@/lib/api/hooks";
import { plural } from "@/lib/format";

/** Deleting a project removes its documents and everything indexed from them, so it asks first. */
export function DeleteProjectDialog({
  workspaceId,
  project,
  onClose,
  onDeleted,
}: {
  workspaceId: string;
  project: { id: string; name: string; document_count: number } | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteCollection(workspaceId);
  return (
    <ConfirmDialog
      open={!!project}
      title={`Delete “${project?.name ?? ""}”?`}
      description={`This removes the project and its ${plural(project?.document_count ?? 0, "document")}, and their search index. It can't be undone.`}
      confirmLabel="Delete project"
      onClose={onClose}
      onConfirm={async () => {
        await remove.mutateAsync(project!.id);
        onDeleted?.();
      }}
    />
  );
}
