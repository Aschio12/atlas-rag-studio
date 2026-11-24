"use client";

import { Eye, FileText, RotateCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toaster";
import { describe } from "@/lib/api/errors";
import { useDeleteDocument, useRetryJob } from "@/lib/api/hooks";
import type { DocumentItem } from "@/lib/api/types";
import { formatBytes, timeAgo } from "@/lib/format";

const STATUS: Record<string, { label: string; tone: "success" | "info" | "danger" | "neutral" }> = {
  ready: { label: "Ready", tone: "success" },
  processing: { label: "Processing", tone: "info" },
  pending: { label: "Waiting", tone: "neutral" },
  failed: { label: "Failed", tone: "danger" },
};

/** A project's documents with where each one is in processing, and what to do about a failure. */
export function DocumentTable({ workspaceId, collectionId, documents, onPreview }: { workspaceId: string; collectionId: string; documents: DocumentItem[]; onPreview?: (document: DocumentItem) => void }) {
  const remove = useDeleteDocument(workspaceId, collectionId);
  const retry = useRetryJob(workspaceId);
  const [deleting, setDeleting] = useState<DocumentItem | null>(null);

  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[34rem] text-left text-sm">
          <caption className="sr-only">Documents in this project</caption>
          <thead className="border-b border-border text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Size</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">Added</th>
              <th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {documents.map((d) => {
              const status = STATUS[d.status] ?? { label: d.status, tone: "neutral" as const };
              return (
                <tr key={d.id}>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-2.5">
                      <FileText aria-hidden className="size-4 shrink-0 text-muted" />
                      <span className="min-w-0">
                        <span className="block max-w-[18rem] truncate font-medium">{d.title}</span>
                        {d.status === "failed" && d.job?.error ? (
                          <span className="block max-w-[18rem] truncate text-xs text-danger">{d.job.error}</span>
                        ) : null}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1.5">
                      <Badge tone={status.tone} dot>
                        {status.label}
                        {d.status === "processing" && d.job ? ` ${d.job.progress}%` : ""}
                      </Badge>
                      {d.status === "processing" && d.job ? (
                        <div
                          role="progressbar"
                          aria-label={`Processing ${d.title}`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={d.job.progress}
                          className="h-1 w-24 overflow-hidden rounded-full bg-surface-3"
                        >
                          <div className="h-full rounded-full bg-info transition-[width]" style={{ width: `${d.job.progress}%` }} />
                        </div>
                      ) : null}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-muted sm:table-cell">{formatBytes(d.size_bytes)}</td>
                  <td className="hidden px-4 py-3 text-muted sm:table-cell">{timeAgo(d.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {d.status === "ready" && onPreview ? (
                        <Button variant="ghost" size="icon-sm" aria-label={`Preview ${d.title}`} onClick={() => onPreview(d)}>
                          <Eye aria-hidden className="size-4" />
                        </Button>
                      ) : null}
                      {d.status === "failed" && d.job ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Retry ${d.title}`}
                          loading={retry.isPending && retry.variables === d.job.id}
                          onClick={() => retry.mutate(d.job!.id, { onError: (e) => toast.error(describe(e).message) })}
                        >
                          <RotateCw aria-hidden className="size-4" />
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="icon-sm" aria-label={`Delete ${d.title}`} onClick={() => setDeleting(d)}>
                        <Trash2 aria-hidden className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ConfirmDialog
        open={!!deleting}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="The document and what was indexed from it are removed. Answers that cited it will no longer find it."
        confirmLabel="Delete document"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast.success("Document deleted");
        }}
      />
    </>
  );
}
