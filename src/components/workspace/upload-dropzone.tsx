"use client";

import { CheckCircle2, CircleAlert, Loader2, UploadCloud } from "lucide-react";
import { useId, useRef, useState } from "react";
import { describe } from "@/lib/api/errors";
import { useUploadDocument } from "@/lib/api/hooks";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

export const ACCEPT = ".pdf,.docx,.pptx,.html,.htm,.md,.markdown,.txt,.csv";

type Entry = { id: number; name: string; size: number; state: "uploading" | "done" | "failed"; error?: string };

/**
 * Drop files here or choose them. They go up one after another, each with its own result: one
 * unsupported file does not stop the rest, and the reason is shown next to it.
 */
export function UploadDropzone({
  workspaceId,
  collectionId,
  disabled,
}: {
  workspaceId: string;
  collectionId: string;
  disabled?: boolean;
}) {
  const upload = useUploadDocument(workspaceId, collectionId);
  const inputId = useId();
  const counter = useRef(0);
  const [over, setOver] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);

  async function send(files: File[]) {
    const added: Entry[] = files.map((f) => ({ id: counter.current++, name: f.name, size: f.size, state: "uploading" }));
    setEntries((current) => [...added, ...current].slice(0, 12));
    const settle = (id: number, patch: Partial<Entry>) =>
      setEntries((current) => current.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    for (const [i, file] of files.entries()) {
      const id = added[i]!.id;
      try {
        await upload.mutateAsync(file);
        settle(id, { state: "done" });
      } catch (error) {
        settle(id, { state: "failed", error: describe(error).message });
      }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!disabled) void send([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors",
          over ? "border-primary bg-primary-soft" : "border-border-strong bg-surface-2 hover:border-primary",
          disabled && "pointer-events-none opacity-60",
        )}
      >
        <UploadCloud aria-hidden className="size-8 text-primary" />
        <span className="text-sm font-medium">Drop files here, or choose them</span>
        <span className="text-xs text-muted">PDF, Word, PowerPoint, HTML, Markdown, text or CSV</span>
        <input
          id={inputId}
          type="file"
          multiple
          accept={ACCEPT}
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // so the same file can be chosen again
            if (files.length) void send(files);
          }}
        />
      </label>
      {entries.length > 0 ? (
        <ul aria-label="Uploads" className="flex flex-col gap-1.5">
          {entries.map((e) => (
            <li key={e.id} className="flex items-start gap-2.5 rounded-md bg-surface-2 px-3 py-2 text-sm">
              {e.state === "uploading" ? (
                <Loader2 aria-label="Uploading" className="mt-0.5 size-4 shrink-0 animate-spin text-info" />
              ) : e.state === "done" ? (
                <CheckCircle2 aria-label="Uploaded" className="mt-0.5 size-4 shrink-0 text-success" />
              ) : (
                <CircleAlert aria-label="Failed" className="mt-0.5 size-4 shrink-0 text-danger" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{e.name}</span>
                <span className={cn("block text-xs", e.state === "failed" ? "text-danger" : "text-muted")}>
                  {e.state === "failed" ? e.error : e.state === "done" ? "Uploaded. Processing has started." : "Uploading…"}
                </span>
              </span>
              <span className="text-xs text-muted">{formatBytes(e.size)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
