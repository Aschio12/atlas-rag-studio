"use client";

import { CalendarClock, ChevronDown, FilePlus2, History, MoreHorizontal, Play, Plus, Webhook, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/chat/code-block";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useAgents } from "@/lib/api/agent-hooks";
import { useAllSources, useAutomationAction, useAutomationOptions, useAutomationRuns, useAutomations, useSaveAutomation } from "@/lib/api/automation-hooks";
import { API_URL } from "@/lib/api/config";
import { describe } from "@/lib/api/errors";
import { useCollections, useWorkspaces } from "@/lib/api/hooks";
import type { Automation, AutomationRun } from "@/lib/api/types";
import { parseEngineTime } from "@/lib/calendar";
import { describeSchedule } from "@/lib/cron";
import { timeAgo, truncate } from "@/lib/format";
import { AutomationForm } from "./automation-form";

const ICONS: Record<string, LucideIcon> = { schedule: CalendarClock, new_document: FilePlus2, webhook: Webhook };
const TONE: Record<string, "success" | "danger" | "info" | "neutral"> = { done: "success", failed: "danger", running: "info", queued: "neutral" };

export function whenText(a: Pick<Automation, "trigger">): string {
  const t = a.trigger as { type?: string; cron?: string; timezone?: string; collection_id?: string | null };
  if (t.type === "schedule") return describeSchedule(t.cron ?? "", t.timezone ?? "UTC");
  if (t.type === "new_document") return t.collection_id ? "When a new document is ready in one project" : "When a new document is ready";
  return "When its webhook is called";
}

export function thenText(a: Pick<Automation, "action">, agentName: (id: string) => string): string {
  const x = a.action as { type?: string; agent_id?: string; channel?: string; url_hint?: string; to?: string };
  if (x.type === "refresh_source") return "Refresh a connector";
  const agent = agentName(x.agent_id ?? "");
  if (x.type === "run_agent") return `Ask ${agent}`;
  const where = x.channel === "email" ? `email ${x.to}` : `${x.channel === "slack" ? "Slack" : "a webhook"} (${x.url_hint ?? ""})`;
  return `Ask ${agent} and send the answer to ${where}`;
}

type Secret = { id: string; token: string };

export function AutomationsTab({ workspaceId }: { workspaceId: string }) {
  const automations = useAutomations(workspaceId);
  const workspaces = useWorkspaces();
  const agents = useAgents(workspaceId);
  const actions = useAutomationAction(workspaceId);
  const role = workspaces.data?.find((w) => w.id === workspaceId)?.role;
  const admin = role === "owner" || role === "admin";
  const [editing, setEditing] = useState<{ automation: Automation | null } | null>(null);
  const [deleting, setDeleting] = useState<Automation | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const agentName = (id: string) => agents.data?.find((a) => a.id === id)?.name ?? "a deleted agent";
  const failed = (e: unknown) => toast.error(describe(e).message);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{admin ? "Run an agent or refresh a connector on its own." : "Only workspace admins can create or change automations."}</p>
        {admin ? (
          <Button variant="accent" size="sm" onClick={() => setEditing({ automation: null })}>
            <Plus aria-hidden className="size-4" /> New automation
          </Button>
        ) : null}
      </div>
      {automations.isPending ? (
        <LoadingRegion label="Loading automations" className="flex flex-col gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></LoadingRegion>
      ) : automations.isError ? (
        <ErrorState title="Can't load automations" message={describe(automations.error).message} onRetry={() => automations.refetch()} />
      ) : automations.data.length === 0 ? (
        <EmptyState icon={<Zap className="size-6" aria-hidden />} title="No automations yet" description="For example: every weekday morning, ask an agent what changed and post the answer to Slack." />
      ) : (
        <ul className="flex flex-col gap-3">
          {automations.data.map((a) => (
            <li key={a.id}>
              <AutomationCard
                workspaceId={workspaceId}
                automation={a}
                then={thenText(a, agentName)}
                admin={admin}
                onToggle={() => actions.toggle.mutate({ id: a.id, enabled: !a.enabled }, { onError: failed })}
                onRun={() => actions.run.mutate(a.id, { onSuccess: () => toast.success("Queued. It starts in a moment."), onError: failed })}
                onEdit={() => setEditing({ automation: a })}
                onDelete={() => setDeleting(a)}
                onRotate={() => actions.rotate.mutate(a.id, { onSuccess: (r) => setSecret({ id: a.id, token: r.token }), onError: failed })}
              />
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <EditAutomation
          workspaceId={workspaceId}
          automation={editing.automation}
          onClose={() => setEditing(null)}
          onSecret={setSecret}
        />
      ) : null}
      {secret ? <SecretDialog secret={secret} onClose={() => setSecret(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="It stops running and its history is removed."
        confirmLabel="Delete automation"
        onClose={() => setDeleting(null)}
        onConfirm={() => actions.remove.mutateAsync(deleting!.id)}
      />
    </div>
  );
}

function AutomationCard({
  workspaceId, automation: a, then, admin, onToggle, onRun, onEdit, onDelete, onRotate,
}: {
  workspaceId: string; automation: Automation; then: string; admin: boolean;
  onToggle: () => void; onRun: () => void; onEdit: () => void; onDelete: () => void; onRotate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const type = String((a.trigger as { type?: string }).type);
  const Icon = ICONS[type] ?? Zap;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-ink"><Icon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{a.name}</h3>
          <p className="text-sm text-muted">{whenText(a)}. {then}.</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            {a.last_status ? <Badge tone={TONE[a.last_status] ?? "neutral"} dot>Last run {a.last_status}</Badge> : <span>Not run yet</span>}
            {a.last_run_at ? <span>{timeAgo(a.last_run_at)}</span> : null}
            {a.next_run_at ? <span>Next: {parseEngineTime(a.next_run_at).toLocaleString()}</span> : null}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" role="switch" aria-label={`${a.name} is on`} checked={a.enabled} disabled={!admin} onChange={onToggle} className="size-4 accent-[var(--primary)]" />
          {a.enabled ? "On" : "Off"}
        </label>
        {admin ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${a.name}`}><MoreHorizontal aria-hidden className="size-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>Edit…</DropdownMenuItem>
              {type === "webhook" ? <DropdownMenuItem onSelect={onRotate}>Replace the secret</DropdownMenuItem> : null}
              <DropdownMenuItem tone="danger" onSelect={onDelete}>Delete…</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <div className="flex gap-2">
        {admin ? <Button variant="outline" size="sm" onClick={onRun} aria-label={`Run ${a.name} now`}><Play aria-hidden className="size-3.5" /> Run now</Button> : null}
        <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
          <History aria-hidden className="size-3.5" /> History <ChevronDown aria-hidden className={open ? "size-3.5 rotate-180" : "size-3.5"} />
        </Button>
      </div>
      {open ? <Runs workspaceId={workspaceId} automationId={a.id} /> : null}
    </Card>
  );
}

function Runs({ workspaceId, automationId }: { workspaceId: string; automationId: string }) {
  const runs = useAutomationRuns(workspaceId, automationId, true);
  if (runs.isPending) return <Skeleton className="h-12" />;
  if (runs.isError) return <p role="alert" className="text-sm text-danger">{describe(runs.error).message}</p>;
  if (runs.data.length === 0) return <p className="text-sm text-muted">No runs yet.</p>;
  return (
    <ul aria-label="Run history" className="flex flex-col gap-2 border-t border-border pt-3">
      {runs.data.map((r) => <RunRow key={r.id} run={r} />)}
    </ul>
  );
}

function RunRow({ run }: { run: AutomationRun }) {
  const result = (run.result ?? {}) as { answer?: string; delivery?: string; source?: string; sync?: Record<string, number> };
  return (
    <li className="rounded-md bg-surface-2 px-3 py-2 text-sm">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={TONE[run.status] ?? "neutral"} dot>{run.status}</Badge>
        <span>{run.trigger.replace("_", " ")}</span>
        <span>{timeAgo(run.created_at)}</span>
        {result.delivery ? <span>{result.delivery}</span> : null}
      </p>
      {run.error ? <p className="mt-1 text-danger">{run.error}</p> : null}
      {result.answer ? <p className="mt-1 break-words whitespace-pre-wrap">{truncate(result.answer, 400)}</p> : null}
      {result.sync ? <p className="mt-1">{result.source}: {Object.entries(result.sync).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(", ") || "nothing changed"}</p> : null}
    </li>
  );
}

function EditAutomation({ workspaceId, automation, onClose, onSecret }: { workspaceId: string; automation: Automation | null; onClose: () => void; onSecret: (s: Secret) => void }) {
  const agents = useAgents(workspaceId);
  const collections = useCollections(workspaceId);
  const sources = useAllSources(workspaceId);
  const options = useAutomationOptions(workspaceId);
  const save = useSaveAutomation(workspaceId);
  const loading = agents.isPending || collections.isPending || sources.isPending || options.isPending;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={automation ? "Edit automation" : "New automation"} description="Pick when it runs and what it does." className="w-[min(94vw,38rem)]">
        {loading ? (
          <Skeleton className="h-72" />
        ) : (
          <AutomationForm
            initial={automation ?? undefined}
            agents={agents.data ?? []}
            collections={collections.data ?? []}
            sources={(sources.data ?? []).map((s) => ({ id: s.id, name: `${s.name} (${s.collection_name})` }))}
            emailEnabled={!!options.data?.email_enabled}
            saving={save.isPending}
            error={save.isError ? describe(save.error).message : null}
            onCancel={onClose}
            onSubmit={(body) =>
              save.mutate(
                { id: automation?.id ?? null, body },
                {
                  onSuccess: (saved) => {
                    toast.success(`Saved “${saved.name}”`);
                    onClose();
                    if (saved.token) onSecret({ id: saved.id, token: saved.token });
                  },
                },
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SecretDialog({ secret, onClose }: { secret: Secret; onClose: () => void }) {
  const address = `${API_URL}/v1/hooks/${secret.id}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Your webhook secret" description="Copy it now. It is not stored in a readable form and will not be shown again." className="w-[min(94vw,38rem)]">
        <CodeBlock lang="secret" code={secret.token} />
        <p className="text-sm text-muted">Call it like this:</p>
        <CodeBlock lang="shell" code={`curl -X POST ${address} \\\n  -H "X-Atlas-Token: ${secret.token}"`} />
        <DialogFooter>
          <Button variant="accent" onClick={onClose}>I have copied it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
