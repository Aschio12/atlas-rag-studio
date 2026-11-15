"use client";

import { Bot, Clock4, Globe, MoreHorizontal, Plus, RefreshCw, Users, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { UploadDropzone } from "@/components/workspace/upload-dropzone";
import { describe } from "@/lib/api/errors";
import {
  useAddUrl,
  useCollections,
  useCreateTeam,
  useDeleteTeam,
  useRuns,
  useSources,
  useSyncSource,
  useTeams,
  useTeamTemplate,
} from "@/lib/api/hooks";
import { buildFeed } from "@/lib/feed";
import { timeAgo, truncate } from "@/lib/format";

function ListSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="flex flex-col gap-2.5">
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </LoadingRegion>
  );
}

// ---- My agents ------------------------------------------------------------------------------

export function AgentsPanel({ workspaceId }: { workspaceId: string }) {
  const runs = useRuns(workspaceId, { limit: 10 });
  if (runs.isPending) return <ListSkeleton label="Loading agent runs" />;
  if (runs.isError) {
    const { message, detail } = describe(runs.error);
    return <ErrorState title="Can't load agent runs" message={message} detail={detail} onRetry={() => runs.refetch()} />;
  }
  if (runs.data.length === 0) {
    return (
      <EmptyState
        icon={<Bot className="size-6" aria-hidden />}
        title="No agent runs yet"
        description="When a question is answered by the agent, or a research job or a team runs, it appears here with every step it took. Asking questions in Studio arrives with the chat in the next phase; until then, runs started through the API show up here."
      />
    );
  }
  const items = buildFeed({ runs: runs.data }, 10);
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => {
        const run = runs.data.find((r) => `run-${r.id}` === item.id)!;
        return (
          <li key={item.id}>
            <Card className="flex items-center gap-3 p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-ink">
                <Bot aria-hidden className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{truncate(run.question, 90)}</p>
                <p className="text-xs text-muted">
                  {run.kind}
                  {run.route ? ` · ${run.route}` : ""} · {timeAgo(item.at)}
                </p>
              </div>
              <Badge tone={item.tone} dot>
                {item.label}
              </Badge>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

// ---- AI teams -------------------------------------------------------------------------------

function NewTeamDialog({ workspaceId, open, onClose }: { workspaceId: string; open: boolean; onClose: () => void }) {
  const template = useTeamTemplate(workspaceId, open);
  const create = useCreateTeam(workspaceId);
  const [yaml, setYaml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const text = yaml ?? template.data?.yaml ?? "";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        title="New AI team"
        description="A team is a researcher, a critic and a writer working from the same documents. Describe it in YAML; the example is a good start."
        className="w-[min(94vw,42rem)]"
      >
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            try {
              const team = await create.mutateAsync(text);
              toast.success(`Created the team “${team.name}”`);
              setYaml(null);
              onClose();
            } catch (err) {
              setError(describe(err).message);
            }
          }}
          className="flex flex-col gap-4"
        >
          {error ? (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          <Field label="Team (YAML)" hint="Name, roles, tools and how many rounds the critic may ask for.">
            <Textarea
              value={text}
              onChange={(e) => setYaml(e.target.value)}
              spellCheck={false}
              placeholder={template.isPending ? "Loading the example…" : ""}
              className="min-h-72 font-mono text-xs"
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={create.isPending} disabled={!text.trim()}>
              Create team
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamsPanel({ workspaceId }: { workspaceId: string }) {
  const teams = useTeams(workspaceId);
  const remove = useDeleteTeam(workspaceId);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
          <Plus aria-hidden className="size-4" /> New team
        </Button>
      </div>
      {teams.isPending ? (
        <ListSkeleton label="Loading teams" />
      ) : teams.isError ? (
        <ErrorState title="Can't load teams" message={describe(teams.error).message} detail={describe(teams.error).detail} onRetry={() => teams.refetch()} />
      ) : teams.data.length === 0 ? (
        <EmptyState
          icon={<Users className="size-6" aria-hidden />}
          title="No teams yet"
          description="A team splits a big question between a researcher, a critic and a writer, and shows its working."
          action={
            <Button variant="accent" onClick={() => setCreating(true)}>
              <Plus aria-hidden className="size-4" /> New team
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {teams.data.map((team) => (
            <li key={team.id}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">{team.name}</h3>
                    <p className="line-clamp-2 text-sm text-muted">{team.description || "No description."}</p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${team.name}`}>
                        <MoreHorizontal aria-hidden className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem tone="danger" onSelect={() => setDeleting({ id: team.id, name: team.name })}>
                        Delete…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5">
                  {team.roles.map((role) => (
                    <Badge key={role} tone="violet">
                      {role}
                    </Badge>
                  ))}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <NewTeamDialog workspaceId={workspaceId} open={creating} onClose={() => setCreating(false)} />
      <ConfirmDialog
        open={!!deleting}
        title={`Delete the team “${deleting?.name ?? ""}”?`}
        description="Its past runs stay in your task history. This can't be undone."
        confirmLabel="Delete team"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync(deleting!.id)}
      />
    </div>
  );
}

// ---- Automations ----------------------------------------------------------------------------

export function AutomationsPanel() {
  return (
    <EmptyState
      icon={<Zap className="size-6" aria-hidden />}
      title="Automations aren't available yet"
      description="Scheduled and triggered jobs (a weekly research brief, re-indexing a web source) need a scheduler the engine doesn't have yet. They arrive in a later phase; nothing here is saved or run today."
    />
  );
}

// ---- Import ---------------------------------------------------------------------------------

function SourcesList({ workspaceId, collectionId }: { workspaceId: string; collectionId: string }) {
  const sources = useSources(workspaceId, collectionId);
  const sync = useSyncSource(workspaceId, collectionId);
  if (sources.isPending) return <Skeleton className="h-12 w-full" />;
  if (sources.isError) return <p className="text-sm text-danger">{describe(sources.error).message}</p>;
  if (sources.data.length === 0) return <p className="text-sm text-muted">No synced sources yet. Web crawls and GitHub repositories added through the API show up here.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {sources.data.map((s) => (
        <li key={s.id} className="flex items-center gap-3 rounded-md bg-surface-2 px-3 py-2.5 text-sm">
          <Globe aria-hidden className="size-4 shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{s.name}</span>
            <span className="block text-xs text-muted">
              {s.type} · {s.document_count} documents{s.last_synced_at ? ` · synced ${timeAgo(s.last_synced_at)}` : ""}
            </span>
          </span>
          <Badge tone={s.status === "failed" ? "danger" : s.status === "running" ? "info" : "success"} dot>
            {s.status}
          </Badge>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Sync ${s.name}`}
            disabled={s.status === "running"}
            onClick={() => sync.mutate(s.id, { onError: (e) => toast.error(describe(e).message) })}
          >
            <RefreshCw aria-hidden className="size-4" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function AddUrlForm({ workspaceId, collectionId }: { workspaceId: string; collectionId: string }) {
  const add = useAddUrl(workspaceId, collectionId);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="flex flex-col gap-2 sm:flex-row sm:items-start"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^https?:\/\/\S+$/i.test(url.trim())) return setError("Enter a web address starting with http:// or https://");
        setError(null);
        try {
          await add.mutateAsync(url.trim());
          toast.success("Page added. Processing has started.");
          setUrl("");
        } catch (err) {
          setError(describe(err).message);
        }
      }}
    >
      <Field label="Add a web page" error={error} className="flex-1">
        <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/policy" />
      </Field>
      <Button type="submit" variant="outline" loading={add.isPending} className="sm:mt-[1.65rem]">
        Add page
      </Button>
    </form>
  );
}

export function ImportPanel({ workspaceId, onNewProject }: { workspaceId: string; onNewProject: () => void }) {
  const projects = useCollections(workspaceId);
  const [chosen, setChosen] = useState<string>("");
  const selected = chosen || projects.data?.[0]?.id || "";

  if (projects.isPending) return <ListSkeleton label="Loading projects" />;
  if (projects.isError) return <ErrorState title="Can't load projects" message={describe(projects.error).message} onRetry={() => projects.refetch()} />;
  if (projects.data.length === 0) {
    return (
      <EmptyState
        icon={<Clock4 className="size-6" aria-hidden />}
        title="Create a project first"
        description="Documents are imported into a project."
        action={
          <Button variant="accent" onClick={onNewProject}>
            <Plus aria-hidden className="size-4" /> New project
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Field label="Import into" className="max-w-sm">
        <Select value={selected} onChange={(e) => setChosen(e.target.value)}>
          {projects.data.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <UploadDropzone key={selected} workspaceId={workspaceId} collectionId={selected} />
      <AddUrlForm key={`url-${selected}`} workspaceId={workspaceId} collectionId={selected} />
      <section className="flex flex-col gap-2" aria-labelledby="sources-title">
        <h3 id="sources-title" className="text-sm font-semibold">
          Synced sources
        </h3>
        <SourcesList workspaceId={workspaceId} collectionId={selected} />
      </section>
      <p className="text-xs text-muted">
        Imported files appear in <Link className="text-primary underline" href={`/w/${workspaceId}/projects/${selected}`}>the project</Link> as they are processed.
      </p>
    </div>
  );
}

