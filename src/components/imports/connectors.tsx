"use client";

import { ChevronDown, FolderGit2, Globe, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useAllSources, useSourceAction } from "@/lib/api/automation-hooks";
import { describe } from "@/lib/api/errors";
import type { Collection, SourceCreate, WorkspaceSource } from "@/lib/api/types";
import { parseEngineTime } from "@/lib/calendar";
import { plural, timeAgo } from "@/lib/format";
import { COUNT_KEYS, syncLog } from "@/lib/sync-log";

const TONE = { idle: "neutral", running: "info", done: "success", failed: "danger" } as const;
const WORD = { idle: "Waiting", running: "Syncing", done: "Synced", failed: "Failed" } as const;

/** Connectors (Phase 9.6): where each one stands, and what its last sync did. */
export function Connectors({ workspaceId, projects }: { workspaceId: string; projects: Collection[] }) {
  const sources = useAllSources(workspaceId);
  const actions = useSourceAction(workspaceId);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<WorkspaceSource | null>(null);

  return (
    <section aria-labelledby="connectors-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 id="connectors-title" className="text-sm font-semibold">Connectors</h3>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)} disabled={projects.length === 0}>
          <Plus aria-hidden className="size-4" /> Connect a source
        </Button>
      </div>
      {sources.isPending ? (
        <LoadingRegion label="Loading connectors"><Skeleton className="h-20 w-full" /></LoadingRegion>
      ) : sources.isError ? (
        <ErrorState title="Can't load connectors" message={describe(sources.error).message} onRetry={() => sources.refetch()} />
      ) : sources.data.length === 0 ? (
        <EmptyState title="Nothing connected" description="Connect a website or a GitHub repository and Atlas keeps a project in step with it." />
      ) : (
        <ul aria-label="Connected sources" className="flex flex-col gap-2.5">
          {sources.data.map((s) => (
            <li key={s.id}>
              <SourceCard
                source={s}
                onSync={() => actions.sync.mutate({ collectionId: s.collection_id, sourceId: s.id }, { onError: (e) => toast.error(describe(e).message) })}
                onDelete={() => setDeleting(s)}
              />
            </li>
          ))}
        </ul>
      )}
      {adding ? <AddSource workspaceId={workspaceId} projects={projects} onClose={() => setAdding(false)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        title={`Disconnect “${deleting?.name ?? ""}”?`}
        description="The documents it brought in are kept. Automations that refresh it will fail."
        confirmLabel="Disconnect"
        onClose={() => setDeleting(null)}
        onConfirm={() => actions.remove.mutateAsync({ collectionId: deleting!.collection_id, sourceId: deleting!.id })}
      />
    </section>
  );
}

function SourceCard({ source: s, onSync, onDelete }: { source: WorkspaceSource; onSync: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const log = syncLog(s.stats);
  const Icon = s.type === "github" ? FolderGit2 : Globe;
  return (
    <Card className="flex flex-col gap-2 p-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <Icon aria-hidden className="size-5 shrink-0 text-muted" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{s.name}</p>
          <p className="text-xs text-muted">
            into {s.collection_name} · {plural(s.document_count, "document")}
            {s.last_synced_at ? ` · last synced ${timeAgo(s.last_synced_at)}` : " · never synced"}
          </p>
        </div>
        <Badge tone={TONE[s.status]} dot>{WORD[s.status]}</Badge>
        <Button variant="ghost" size="icon-sm" aria-label={`Sync ${s.name} now`} disabled={s.status === "running"} onClick={onSync}>
          <RefreshCw aria-hidden className={s.status === "running" ? "size-4 animate-spin" : "size-4"} />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Disconnect ${s.name}`} onClick={onDelete}><Trash2 aria-hidden className="size-4" /></Button>
      </div>
      {s.error ? <p className="text-sm text-danger">{s.error}</p> : null}
      <Button variant="ghost" size="sm" className="self-start text-muted" aria-expanded={open} onClick={() => setOpen(!open)}>
        Last sync log <ChevronDown aria-hidden className={open ? "size-3.5 rotate-180" : "size-3.5"} />
      </Button>
      {open ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface-2 p-3 text-xs">
          {s.started_at ? <p className="text-muted">Started {parseEngineTime(s.started_at).toLocaleString()}{s.finished_at ? `, finished ${parseEngineTime(s.finished_at).toLocaleString()}` : ""}</p> : <p className="text-muted">It has not run yet.</p>}
          {s.started_at ? (
            <p className="flex flex-wrap gap-1.5">
              {COUNT_KEYS.map((k) => <Badge key={k} tone={k === "failed" && log.counts[k] ? "danger" : "outline"}>{log.counts[k]} {k}</Badge>)}
            </p>
          ) : null}
          {log.warnings.map((w) => <p key={w} className="text-warning">{w}</p>)}
          {log.entries.length > 0 ? (
            <ul aria-label={`Sync log of ${s.name}`} className="max-h-56 overflow-y-auto">
              {log.entries.map((e, i) => (
                <li key={`${e.item}-${i}`} className="flex gap-2 border-t border-border py-1">
                  <span className={e.error ? "w-20 shrink-0 font-medium text-danger" : "w-20 shrink-0 text-muted"}>{e.outcome}</span>
                  <span className="min-w-0 flex-1 break-all">{e.item}{e.error ? <span className="block text-danger">{e.error}</span> : null}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function AddSource({ workspaceId, projects, onClose }: { workspaceId: string; projects: Collection[]; onClose: () => void }) {
  const { add } = useSourceAction(workspaceId);
  const [kind, setKind] = useState<"web" | "github">("web");
  const [project, setProject] = useState(projects[0]?.id ?? "");
  const [address, setAddress] = useState("");
  const [mode, setMode] = useState<"sitemap" | "links">("sitemap");
  const [limit, setLimit] = useState(50);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = address.trim();
    if (kind === "web" && !/^https?:\/\/\S+$/i.test(value)) return setProblem("Enter a web address starting with http:// or https://");
    if (kind === "github" && !value.includes("/")) return setProblem("Enter a repository as owner/name.");
    setProblem(null);
    const body = (kind === "web" ? { type: "web", config: { url: value, mode, max_pages: limit } } : { type: "github", config: { repo: value, max_files: limit } }) as SourceCreate;
    add.mutate({ collectionId: project, body }, { onSuccess: () => { toast.success("Connected. The first sync has started."); onClose(); } });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Connect a source" description="It syncs once now. Sync it again whenever you like, or let an automation do it.">
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          {problem || add.isError ? <p role="alert" className="text-sm font-medium text-danger">{problem ?? describe(add.error).message}</p> : null}
          <Field label="Kind">
            <Select value={kind} onChange={(e) => { setKind(e.target.value as "web" | "github"); setAddress(""); }}>
              <option value="web">Website</option>
              <option value="github">GitHub repository</option>
            </Select>
          </Field>
          <Field label="Into project">
            <Select value={project} onChange={(e) => setProject(e.target.value)}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label={kind === "web" ? "Address" : "Repository"}>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={kind === "web" ? "https://docs.example.com/" : "owner/name"} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {kind === "web" ? (
              <Field label="How to find pages">
                <Select value={mode} onChange={(e) => setMode(e.target.value as "sitemap" | "links")}>
                  <option value="sitemap">Read the sitemap</option>
                  <option value="links">Follow links</option>
                </Select>
              </Field>
            ) : null}
            <Field label={kind === "web" ? "Most pages" : "Most files"}>
              <Select value={String(limit)} onChange={(e) => setLimit(Number(e.target.value))}>
                {[10, 25, 50, 100, 200].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="accent" loading={add.isPending}>Connect</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
