/**
 * What an ingestion job's state means in words (Phase 8.8). The engine moves a document through
 * queued, parsing, chunking, enriching, embedding and indexing, then done (or failed); its progress
 * is a percentage from 0 to 99 until the job is done.
 */
export type JobStateName = "queued" | "parsing" | "chunking" | "enriching" | "embedding" | "indexing" | "done" | "failed";

const STAGES: Record<JobStateName, { label: string; step: number }> = {
  queued: { label: "Waiting for its turn", step: 0 },
  parsing: { label: "Reading the file", step: 1 },
  chunking: { label: "Splitting it into passages", step: 2 },
  enriching: { label: "Adding context to the passages", step: 3 },
  embedding: { label: "Embedding the passages", step: 4 },
  indexing: { label: "Making it searchable", step: 5 },
  done: { label: "Ready", step: 6 },
  failed: { label: "Failed", step: 6 },
};

export const STAGE_COUNT = 6;

export type JobSnapshot = { id?: string; document_id?: string; state: string; progress: number; attempts?: number; error?: string | null; document_status?: string };

export function stageOf(state: string): { label: string; step: number } {
  return STAGES[state as JobStateName] ?? { label: state, step: 0 };
}

export const isFinished = (state: string) => state === "done" || state === "failed";

/** A percentage that only ever moves forward and stays between 0 and 100. */
export function percent(progress: number, state: string): number {
  if (state === "done") return 100;
  const p = Number.isFinite(progress) ? progress : 0;
  return Math.min(Math.max(Math.round(p), 0), 99);
}

/** Keep the furthest progress seen: a retry or a late event must not move a bar backwards. */
export function advance(current: JobSnapshot | null, next: JobSnapshot): JobSnapshot {
  if (!current || next.state === "failed" || isFinished(current.state)) {
    // a retry starts over (failed to queued): take it as it comes
    return next;
  }
  return { ...next, progress: Math.max(current.progress, next.progress) };
}
