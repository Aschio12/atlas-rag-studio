"use client";

import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/chat/code-block";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAgents } from "@/lib/api/agent-hooks";
import { API_URL } from "@/lib/api/config";
import { describe } from "@/lib/api/errors";
import { useWidgetSiteActions, useWidgetSites } from "@/lib/api/platform-hooks";
import type { Agent, WidgetSite } from "@/lib/api/types";

export const snippet = (key: string) => `<script src="${API_URL}/widget.js" data-key="${key}"></script>`;

export const originsOf = (text: string) => text.split(/[\s,]+/).map((o) => o.trim()).filter(Boolean);

/** Websites allowed to embed the chat (Phase 10.6). */
export function WidgetSites({ workspaceId }: { workspaceId: string }) {
  const sites = useWidgetSites(workspaceId);
  const agents = useAgents(workspaceId);
  const { remove } = useWidgetSiteActions(workspaceId);
  const [editing, setEditing] = useState<{ site: WidgetSite | null } | null>(null);
  const [deleting, setDeleting] = useState<WidgetSite | null>(null);
  // a public chat must not read everything: only agents limited to projects can be used
  const usable = (agents.data ?? []).filter((a) => a.config.collection_ids?.length);

  return (
    <section aria-labelledby="widget-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="widget-title" className="text-sm font-semibold">Chat widget</h2>
          <p className="text-sm text-muted">Put an agent on your own website. Visitors only reach the projects that agent is limited to.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setEditing({ site: null })} disabled={usable.length === 0}>
          <Plus aria-hidden className="size-4" /> Add a website
        </Button>
      </div>
      {agents.data && usable.length === 0 ? <p className="text-sm text-warning">First make an agent and tick the projects it may read.</p> : null}
      {sites.isPending ? (
        <Skeleton className="h-20" />
      ) : sites.isError ? (
        <p role="alert" className="text-sm text-danger">{describe(sites.error).message}</p>
      ) : sites.data.length === 0 ? (
        <p className="text-sm text-muted">No websites yet.</p>
      ) : (
        <ul aria-label="Websites" className="flex flex-col gap-3">
          {sites.data.map((site) => (
            <li key={site.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{site.name}</p>
                <Badge tone={site.enabled ? "success" : "neutral"} dot>{site.enabled ? "On" : "Off"}</Badge>
                <span className="min-w-0 flex-1 truncate text-xs text-muted">{site.allowed_origins.join(", ")}</span>
                <Button asChild variant="ghost" size="sm">
                  <a href={`${API_URL}/widget/${site.key}`} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden className="size-3.5" /> Preview</a>
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Edit ${site.name}`} onClick={() => setEditing({ site })}><Pencil aria-hidden className="size-4" /></Button>
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${site.name}`} onClick={() => setDeleting(site)}><Trash2 aria-hidden className="size-4" /></Button>
              </div>
              <CodeBlock lang="html" code={snippet(site.key)} />
            </li>
          ))}
        </ul>
      )}
      {editing ? <SiteForm workspaceId={workspaceId} site={editing.site} agents={usable} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={!!deleting}
        title={`Remove “${deleting?.name ?? ""}”?`}
        description="The chat on that website stops working."
        confirmLabel="Remove website"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync(deleting!.id)}
      />
    </section>
  );
}

function SiteForm({ workspaceId, site, agents, onClose }: { workspaceId: string; site: WidgetSite | null; agents: Agent[]; onClose: () => void }) {
  const { save } = useWidgetSiteActions(workspaceId);
  const [name, setName] = useState(site?.name ?? "");
  const [agentId, setAgentId] = useState(site?.agent_id ?? agents[0]?.id ?? "");
  const [origins, setOrigins] = useState(site?.allowed_origins.join("\n") ?? "");
  const [enabled, setEnabled] = useState(site?.enabled ?? true);
  const ready = name.trim() && agentId && originsOf(origins).length > 0;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={site ? "Edit website" : "Add a website"} description="Only the listed addresses can show the chat.">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ready) return;
            save.mutate({ id: site?.id ?? null, body: { name: name.trim(), agent_id: agentId, allowed_origins: originsOf(origins), enabled } }, { onSuccess: onClose });
          }}
        >
          {save.isError ? <p role="alert" className="text-sm font-medium text-danger">{describe(save.error).message}</p> : null}
          <Field label="Name"><Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="Shop" /></Field>
          <Field label="Agent">
            <Select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <Field label="Allowed addresses" hint="One per line, like https://www.example.com">
            <Textarea rows={3} value={origins} onChange={(e) => setOrigins(e.target.value)} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4 accent-[var(--primary)]" /> The chat is on
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="accent" loading={save.isPending} disabled={!ready}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
