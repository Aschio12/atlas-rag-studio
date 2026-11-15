/**
 * The home page's activity feed: ingestion jobs, agent/research/team runs and evaluation runs
 * merged into one list, newest first. The three sources have different shapes; this is the one
 * place that knows how to say each of them in words.
 */
import { truncate } from "./format";

export type Tone = "success" | "info" | "warning" | "danger" | "neutral";

export type JobLike = {
  id: string;
  document_title: string;
  state: string;
  progress: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};
export type RunLike = {
  id: string;
  kind: string;
  question: string;
  status: string;
  progress: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};
export type EvalLike = {
  id: string;
  suite: string;
  config_name: string;
  status: string;
  progress: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
};

export type FeedItem = {
  id: string;
  kind: "ingest" | "run" | "eval";
  title: string;
  detail: string;
  label: string;
  tone: Tone;
  progress: number | null;
  at: string;
  /** The id of the thing itself (the job, the run), for acting on it. */
  sourceId: string;
  /** A failed ingestion job can be retried; a run still going can be cancelled. */
  action: "retry" | "cancel" | null;
};

const RUN_KIND: Record<string, string> = { agent: "Agent", research: "Research", team: "Team" };

function fromJob(job: JobLike): FeedItem {
  const base = {
    id: `job-${job.id}`, kind: "ingest" as const, at: job.finished_at ?? job.created_at, sourceId: job.id,
    action: (job.state === "failed" ? "retry" : null) as FeedItem["action"],
  };
  switch (job.state) {
    case "done":
      return { ...base, title: `${job.document_title} is ready`, detail: "Searchable now.", label: "Ready", tone: "success", progress: null };
    case "failed":
      return {
        ...base,
        title: `${job.document_title} could not be processed`,
        detail: job.error ?? "Open Tasks for the reason.",
        label: "Failed",
        tone: "danger",
        progress: null,
      };
    case "queued":
      return { ...base, title: `${job.document_title} is waiting`, detail: "Queued for processing.", label: "Queued", tone: "neutral", progress: null };
    default:
      return {
        ...base,
        title: `Processing ${job.document_title}`,
        detail: `Step: ${job.state}`,
        label: "Processing",
        tone: "info",
        progress: job.progress,
      };
  }
}

function fromRun(run: RunLike): FeedItem {
  const kind = RUN_KIND[run.kind] ?? "Run";
  const base = {
    id: `run-${run.id}`, kind: "run" as const, at: run.finished_at ?? run.created_at, sourceId: run.id,
    action: (run.status === "running" ? "cancel" : null) as FeedItem["action"],
  };
  const title = `${kind}: ${truncate(run.question, 70)}`;
  switch (run.status) {
    case "done":
      return { ...base, title, detail: "Finished.", label: "Done", tone: "success", progress: null };
    case "failed":
      return { ...base, title, detail: run.error ?? "It did not finish.", label: "Failed", tone: "danger", progress: null };
    case "cancelled":
      return { ...base, title, detail: "Stopped before it finished.", label: "Cancelled", tone: "neutral", progress: null };
    default:
      return { ...base, title, detail: "Working on it.", label: "Running", tone: "info", progress: run.progress };
  }
}

function fromEval(run: EvalLike): FeedItem {
  const base = { id: `eval-${run.id}`, kind: "eval" as const, at: run.finished_at ?? run.created_at, sourceId: run.id, action: null };
  const title = `Evaluation of ${run.suite} (${run.config_name})`;
  switch (run.status) {
    case "completed":
      return { ...base, title, detail: "New scores are ready.", label: "Done", tone: "success", progress: null };
    case "failed":
      return { ...base, title, detail: run.error ?? "It did not finish.", label: "Failed", tone: "danger", progress: null };
    default:
      return { ...base, title, detail: "Scoring questions.", label: "Running", tone: "info", progress: run.progress };
  }
}

export function buildFeed(
  input: { jobs?: JobLike[]; runs?: RunLike[]; evals?: EvalLike[] },
  limit = 12,
): FeedItem[] {
  const all = [
    ...(input.jobs ?? []).map(fromJob),
    ...(input.runs ?? []).map(fromRun),
    ...(input.evals ?? []).map(fromEval),
  ];
  const time = (item: FeedItem) => Date.parse(item.at.endsWith("Z") || /[+-]\d\d:?\d\d$/.test(item.at) ? item.at : `${item.at}Z`) || 0;
  return all.sort((a, b) => time(b) - time(a)).slice(0, limit);
}

const RECENT_MS = 24 * 60 * 60 * 1000;

function ms(iso: string | null): number {
  if (!iso) return 0;
  return Date.parse(iso.endsWith("Z") || /[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`) || 0;
}

/**
 * Is anything in flight, or did something fail in the last day? Drives the red dot on Tasks. An
 * old failure is still listed on the Tasks page, but it no longer nags from the sidebar.
 */
export function needsAttention(
  input: { jobs?: JobLike[]; runs?: RunLike[]; evals?: EvalLike[] },
  now: number = Date.now(),
): boolean {
  const recent = (when: string | null, fallback: string) => now - (ms(when) || ms(fallback)) < RECENT_MS;
  return (
    (input.jobs ?? []).some((j) => (j.state === "failed" ? recent(j.finished_at, j.created_at) : j.state !== "done")) ||
    (input.runs ?? []).some((r) => (r.status === "failed" ? recent(r.finished_at, r.created_at) : r.status === "running")) ||
    (input.evals ?? []).some((e) => (e.status === "failed" ? recent(e.finished_at, e.created_at) : e.status === "running"))
  );
}
