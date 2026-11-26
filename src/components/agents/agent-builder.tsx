"use client";

import { ArrowLeft, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { ErrorState, PageHeader } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { bodyOf, draftErrors, draftFrom, NEW_AGENT, sameDraft, type AgentDraft, type SearchMode, type Strategy } from "@/lib/agent-draft";
import { useAgent, useAgentOptions, useDeleteAgent, useSaveAgent } from "@/lib/api/agent-hooks";
import { describe } from "@/lib/api/errors";
import { useCollections } from "@/lib/api/hooks";
import type { AgentOptionsInfo, Collection } from "@/lib/api/types";
import { TestChat } from "./test-chat";

/** Build or change an agent (Phase 9.1): the form on the left, a live test chat on the right. */
export function AgentBuilder({ workspaceId, agentId }: { workspaceId: string; agentId: string | null }) {
  const agent = useAgent(workspaceId, agentId);
  const options = useAgentOptions(workspaceId);
  const collections = useCollections(workspaceId);
  const failed = [agent, options, collections].find((q) => q.isError);

  if (failed) {
    return <ErrorState title="Can't open the agent builder" message={describe(failed.error).message} onRetry={() => void failed.refetch()} />;
  }
  if ((agentId && agent.isPending) || options.isPending || collections.isPending) {
    return (
      <LoadingRegion label="Loading the agent" className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-96" />
        <Skeleton className="h-96" />
      </LoadingRegion>
    );
  }
  const initial = agent.data ? draftFrom(agent.data) : NEW_AGENT;
  return <Builder key={agent.data?.id ?? "new"} workspaceId={workspaceId} agentId={agentId} initial={initial} options={options.data!} collections={collections.data!} />;
}

function Builder({ workspaceId, agentId, initial, options, collections }: { workspaceId: string; agentId: string | null; initial: AgentDraft; options: AgentOptionsInfo; collections: Collection[] }) {
  const router = useRouter();
  const save = useSaveAgent(workspaceId);
  const remove = useDeleteAgent(workspaceId);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const set = <K extends keyof AgentDraft>(key: K, value: AgentDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const errors = draftErrors(draft);
  const dirty = !agentId || !sameDraft(saved, draft);
  const hub = `/w/${workspaceId}/projects?tab=agents`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    try {
      const result = await save.mutateAsync({ id: agentId, body: bodyOf(draft) });
      toast.success(`Saved “${result.name}”`);
      setSaved(draft);
      if (!agentId) router.replace(`/w/${workspaceId}/agents/${result.id}`);
    } catch (error) {
      toast.error("Could not save the agent", { description: describe(error).message });
    }
  }

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const toolNames = options.tools.map((t) => t.name);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={agentId ? saved.name : "New agent"}
        description="Who it is, what it reads and how it searches."
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href={hub}><ArrowLeft aria-hidden className="size-4" /> All agents</Link>
          </Button>
        }
      />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <form onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-5">
          <Field label="Name" error={tried ? errors.name : null}>
            <Input value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Support bot" />
          </Field>
          <Field label="Short description">
            <Input value={draft.description} onChange={(e) => set("description", e.target.value)} maxLength={500} />
          </Field>
          <Field label="Persona" error={errors.persona ?? null} hint="Its role and tone. It never overrides the workspace rules or the need to cite sources.">
            <Textarea rows={4} value={draft.persona} onChange={(e) => set("persona", e.target.value)} placeholder="You are a friendly support agent. Answer in short, plain sentences." />
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Reads from</legend>
            <p className="text-xs text-muted">{draft.collectionIds.length === 0 ? "Every project in the workspace." : "Only the projects you tick."}</p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {collections.map((c) => (
                <Check key={c.id} label={c.name} checked={draft.collectionIds.includes(c.id)} onChange={() => set("collectionIds", toggle(draft.collectionIds, c.id))} />
              ))}
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">Tools</legend>
            <Check label="Every tool the workspace allows" checked={draft.tools === null} onChange={() => set("tools", draft.tools === null ? toolNames : null)} />
            {draft.tools !== null ? (
              <div className="grid gap-1.5 pl-6 sm:grid-cols-2">
                {options.tools.map((t) => (
                  <Check key={t.name} label={t.name} title={t.description} checked={draft.tools!.includes(t.name)} onChange={() => set("tools", toggle(draft.tools!, t.name))} />
                ))}
              </div>
            ) : null}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Model">
              <Select value={draft.model} onChange={(e) => set("model", e.target.value)}>
                <option value="">Server default ({options.models[0]})</option>
                {options.models.slice(1).map((m) => <option key={m} value={m}>{m}</option>)}
                {draft.model && !options.models.includes(draft.model) ? <option value={draft.model}>{draft.model} (no longer allowed)</option> : null}
              </Select>
            </Field>
            <Field label="How it works">
              <Select value={draft.strategy} onChange={(e) => set("strategy", e.target.value as Strategy)}>
                <option value="auto">Auto: picks per question</option>
                <option value="simple">Simple: search once</option>
                <option value="agent">Agent: plan, search, check</option>
              </Select>
            </Field>
            <Field label="Search by">
              <Select value={draft.mode} onChange={(e) => set("mode", e.target.value as SearchMode)}>
                <option value="hybrid">Meaning and keywords</option>
                <option value="dense">Meaning only</option>
                <option value="sparse">Keywords only</option>
              </Select>
            </Field>
            <Field label="Passages to use">
              <Select value={String(draft.topK)} onChange={(e) => set("topK", Number(e.target.value))}>
                {[...new Set([3, 5, 8, 10, 15, 20, draft.topK])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
            <Field label="Reranking">
              <Select value={draft.rerank === null ? "auto" : draft.rerank ? "on" : "off"} onChange={(e) => set("rerank", e.target.value === "auto" ? null : e.target.value === "on")}>
                <option value="auto">Automatic</option>
                <option value="on" disabled={!options.reranker}>On{options.reranker ? "" : " (no reranker set up)"}</option>
                <option value="off">Off</option>
              </Select>
            </Field>
            <Field label={`Creativity: ${draft.temperature.toFixed(1)}`}>
              <input type="range" min={0} max={1} step={0.1} value={draft.temperature} onChange={(e) => set("temperature", Number(e.target.value))} className="accent-[var(--primary)]" />
            </Field>
          </div>
          <Check label="Use the knowledge graph where a project has one" checked={draft.graph} onChange={() => set("graph", !draft.graph)} />
          <Field label="Starter questions" hint="One per line, up to six.">
            <Textarea rows={3} value={draft.suggestions.join("\n")} onChange={(e) => set("suggestions", e.target.value.split("\n").slice(0, 6))} />
          </Field>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <Button type="submit" variant="accent" loading={save.isPending} disabled={!dirty}>
              <Save aria-hidden className="size-4" /> {agentId ? "Save changes" : "Create agent"}
            </Button>
            <p className="text-xs text-muted" role="status">{agentId && !dirty ? "Saved" : agentId ? "Unsaved changes" : ""}</p>
            {agentId ? (
              <Button type="button" variant="danger" size="sm" className="ml-auto" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden className="size-4" /> Delete
              </Button>
            ) : null}
          </div>
        </form>
        <TestChat workspaceId={workspaceId} draft={draft} hasReranker={options.reranker} />
      </div>
      <ConfirmDialog
        open={deleting}
        title={`Delete “${saved.name}”?`}
        description="Automations that use it will stop working. Past conversations stay."
        confirmLabel="Delete agent"
        onClose={() => setDeleting(false)}
        onConfirm={async () => {
          await remove.mutateAsync(agentId!);
          toast.success("Agent deleted");
          router.replace(hub);
        }}
      />
    </div>
  );
}

export function Check({ label, checked, onChange, title }: { label: string; checked: boolean; onChange: () => void; title?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm" title={title}>
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-[var(--primary)]" />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );
}
