"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Eye, Loader2, RotateCw, UploadCloud, WifiOff } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { describe } from "@/lib/api/errors";
import { keys, useRetryJob, useUploadDocument } from "@/lib/api/hooks";
import { authHeaders, streamUrl } from "@/lib/api/stream";
import { formatBytes } from "@/lib/format";
import { advance, isFinished, percent, stageOf, type JobSnapshot } from "@/lib/jobs";
import { json } from "@/lib/sse";
import { useEventStream } from "@/lib/use-event-stream";
import { cn } from "@/lib/utils";

export const ACCEPT = ".pdf,.docx,.pptx,.html,.htm,.md,.markdown,.txt,.csv";

type Entry = {
  id: number;
  name: string;
  size: number;
  /** Sending the file; then the engine works on it (`processing`); or the upload itself failed. */
  phase: "uploading" | "processing" | "failed";
  error?: string;
  documentId?: string;
  jobId?: string;
  /** The engine answered with a document that needs no processing (it was ready already). */
  ready?: boolean;
};

export type PreviewTarget = { id: string; title: string };

/**
 * Drop files here or choose them (Phase 8.8). They go up one after another, and each one then shows
 * the engine's own progress on it (reading, splitting, embedding, indexing) from the job's event
 * stream, until it is ready to preview. One unsupported file does not stop the rest, and the
 * reason is shown next to it. The browser cannot report how much of an upload has been sent, so
 * "Uploading" is a plain spinner; the bar starts when the engine takes over.
 */
export function UploadDropzone({
  workspaceId,
  collectionId,
  disabled,
  onPreview,
}: {
  workspaceId: string;
  collectionId: string;
  disabled?: boolean;
  onPreview?: (document: PreviewTarget) => void;
}) {
  const upload = useUploadDocument(workspaceId, collectionId);
  const inputId = useId();
  const counter = useRef(0);
  const [over, setOver] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);

  async function send(files: File[]) {
    const added: Entry[] = files.map((f) => ({ id: counter.current++, name: f.name, size: f.size, phase: "uploading" }));
    setEntries((current) => [...added, ...current].slice(0, 12));
    const settle = (id: number, patch: Partial<Entry>) => setEntries((current) => current.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    for (const [i, file] of files.entries()) {
      const id = added[i]!.id;
      try {
        const document = await upload.mutateAsync(file);
        settle(id, { phase: "processing", documentId: document.id, jobId: document.job?.id, ready: document.status === "ready" });
      } catch (error) {
        settle(id, { phase: "failed", error: describe(error).message });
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
            <li key={e.id} className="rounded-md bg-surface-2 px-3 py-2.5 text-sm">
              <UploadRow entry={e} workspaceId={workspaceId} collectionId={collectionId} onPreview={onPreview} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Frame({ entry, icon, children }: { entry: Entry; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{entry.name}</p>
        {children}
      </div>
      <span className="text-xs text-muted">{formatBytes(entry.size)}</span>
    </div>
  );
}

function UploadRow({ entry, workspaceId, collectionId, onPreview }: { entry: Entry; workspaceId: string; collectionId: string; onPreview?: (d: PreviewTarget) => void }) {
  if (entry.phase === "uploading") {
    return (
      <Frame entry={entry} icon={<Loader2 aria-label="Uploading" className="size-4 animate-spin text-info" />}>
        <p className="text-xs text-muted">Uploading…</p>
      </Frame>
    );
  }
  if (entry.phase === "failed") {
    return (
      <Frame entry={entry} icon={<CircleAlert aria-label="Failed" className="size-4 text-danger" />}>
        <p className="text-xs text-danger">{entry.error}</p>
      </Frame>
    );
  }
  if (!entry.jobId) {
    // no job came back (defensive: the engine always starts one for a new file)
    return entry.ready ? (
      <ReadyRow entry={entry} onPreview={onPreview} />
    ) : (
      <Frame entry={entry} icon={<CheckCircle2 aria-label="Uploaded" className="size-4 text-success" />}>
        <p className="text-xs text-muted">Uploaded. Its progress shows in the list below.</p>
      </Frame>
    );
  }
  return <JobRow entry={entry} jobId={entry.jobId} workspaceId={workspaceId} collectionId={collectionId} onPreview={onPreview} />;
}

function ReadyRow({ entry, onPreview }: { entry: Entry; onPreview?: (d: PreviewTarget) => void }) {
  return (
    <Frame entry={entry} icon={<CheckCircle2 aria-label="Ready" className="size-4 text-success" />}>
      <div className="flex items-center gap-2">
        <p className="text-xs text-muted">Ready to ask about.</p>
        {onPreview && entry.documentId ? (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => onPreview({ id: entry.documentId!, title: entry.name })}>
            <Eye aria-hidden className="size-3.5" /> Preview
          </Button>
        ) : null}
      </div>
    </Frame>
  );
}

/** One document's processing, followed live. */
function JobRow({ entry, jobId, workspaceId, collectionId, onPreview }: { entry: Entry; jobId: string; workspaceId: string; collectionId: string; onPreview?: (d: PreviewTarget) => void }) {
  const qc = useQueryClient();
  const retry = useRetryJob(workspaceId);
  const [snapshot, setSnapshot] = useState<JobSnapshot | null>(null);
  const latest = useRef<JobSnapshot | null>(null);

  const { status, restart } = useEventStream(streamUrl(`/v1/workspaces/${workspaceId}/jobs/${jobId}/events`), {
    headers: authHeaders(),
    onEvent: (event) => {
      let next: JobSnapshot;
      if (event.event === "job") next = advance(latest.current, json<JobSnapshot>(event));
      else if (event.event === "gone") next = { state: "failed", progress: 0, error: "This document was deleted." };
      else return;
      const was = latest.current;
      latest.current = next;
      setSnapshot(next);
      // the table below follows its own polling, but a finished file should show there at once
      if (isFinished(next.state) && !(was && isFinished(was.state))) void qc.invalidateQueries({ queryKey: keys.documents(workspaceId, collectionId) });
    },
  });

  const state = snapshot?.state ?? "queued";
  const stage = stageOf(state);
  const value = percent(snapshot?.progress ?? 0, state);

  if (state === "failed") {
    return (
      <Frame entry={entry} icon={<CircleAlert aria-label="Failed" className="size-4 text-danger" />}>
        <p className="text-xs text-danger">{snapshot?.error || "Processing failed."}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-1.5"
          loading={retry.isPending}
          onClick={() =>
            retry.mutate(jobId, {
              onSuccess: () => {
                latest.current = null;
                setSnapshot(null);
                restart();
              },
            })
          }
        >
          <RotateCw aria-hidden className="size-3.5" /> Try again
        </Button>
      </Frame>
    );
  }
  if (state === "done") return <ReadyRow entry={entry} onPreview={onPreview} />;
  return (
    <Frame entry={entry} icon={<Loader2 aria-label="Processing" className="size-4 animate-spin text-info" />}>
      <div
        role="progressbar"
        aria-label={`Processing ${entry.name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${stage.label}, ${value}%`}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3"
      >
        <div className="h-full rounded-full bg-info transition-[width] duration-500" style={{ width: `${Math.max(value, 3)}%` }} />
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
        {stage.label} · {value}%
        {status === "error" ? (
          <span className="inline-flex items-center gap-1 text-warning" role="status">
            <WifiOff aria-hidden className="size-3" /> Not live right now. The list below still updates.
          </span>
        ) : null}
      </p>
    </Frame>
  );
}
