"use client";

import { ArrowDown, CornerLeftUp, PenLine, Search, ShieldQuestion } from "lucide-react";
import { useState } from "react";
import { Check } from "@/components/agents/agent-builder";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { NEW_TEAM, teamErrors, toYaml, type TeamDraft } from "@/lib/team-config";

/**
 * The visual team builder (Phase 9.3): the three roles drawn in the order work passes between
 * them, including the critic sending the researcher out again. The YAML it writes can be read
 * underneath.
 */
export function TeamBuilder({
  initial = NEW_TEAM,
  tools,
  saving,
  error,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: TeamDraft;
  tools: string[];
  saving: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (yaml: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [tried, setTried] = useState(false);
  const problems = teamErrors(draft);
  const set = (patch: Partial<TeamDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const researcher = (patch: Partial<TeamDraft["researcher"]>) => set({ researcher: { ...draft.researcher, ...patch } });
  const picked = draft.researcher.tools;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (problems.length === 0) onSubmit(toYaml(draft));
      }}
    >
      {error || (tried && problems.length > 0) ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{tried && problems.length ? problems.join(" ") : error}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Team name">
          <Input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="report-team" />
        </Field>
        <Field label="What it is for">
          <Input value={draft.description} maxLength={500} onChange={(e) => set({ description: e.target.value })} />
        </Field>
      </div>

      <ol aria-label="Roles and handoffs" className="flex flex-col">
        <li>
          <RoleCard icon={Search} title="1 · Researcher" note="Gathers evidence with tools.">
            <Field label="Researcher name"><Input value={draft.researcher.name} onChange={(e) => researcher({ name: e.target.value })} /></Field>
            <Field label="Researcher instructions"><Textarea rows={2} maxLength={1500} value={draft.researcher.instructions} onChange={(e) => researcher({ instructions: e.target.value })} /></Field>
            <Check label="Every tool the workspace allows" checked={picked === null} onChange={() => researcher({ tools: picked === null ? tools : null })} />
            {picked !== null ? (
              <div className="grid gap-1.5 pl-6 sm:grid-cols-2">
                {tools.map((t) => (
                  <Check key={t} label={t} checked={picked.includes(t)} onChange={() => researcher({ tools: picked.includes(t) ? picked.filter((x) => x !== t) : [...picked, t] })} />
                ))}
              </div>
            ) : null}
            <Field label="Most tool calls per round" className="max-w-48">
              <Select value={String(draft.researcher.maxSteps)} onChange={(e) => researcher({ maxSteps: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
          </RoleCard>
        </li>
        <Handoff label="hands over what it found" />
        <li>
          {draft.critic ? (
            <RoleCard
              icon={ShieldQuestion}
              title="2 · Critic"
              note="Says whether the evidence is enough, and names the gaps."
              action={<Button type="button" variant="ghost" size="sm" onClick={() => set({ critic: null })}>Remove critic</Button>}
            >
              <Field label="Critic name"><Input value={draft.critic.name} onChange={(e) => set({ critic: { ...draft.critic!, name: e.target.value } })} /></Field>
              <Field label="Critic instructions"><Textarea rows={2} maxLength={1500} value={draft.critic.instructions} onChange={(e) => set({ critic: { ...draft.critic!, instructions: e.target.value } })} /></Field>
              <div className="flex flex-wrap items-center gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
                <CornerLeftUp aria-hidden className="size-4" />
                <label className="flex items-center gap-2">
                  Gaps go back to the researcher, for up to
                  <Select aria-label="Research rounds" value={String(draft.maxRounds)} onChange={(e) => set({ maxRounds: Number(e.target.value) })} className="h-8 w-auto py-0">
                    {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                  {draft.maxRounds === 1 ? "round" : "rounds"}
                </label>
              </div>
            </RoleCard>
          ) : (
            <Button type="button" variant="outline" className="w-full border-dashed" onClick={() => set({ critic: NEW_TEAM.critic })}>
              <ShieldQuestion aria-hidden className="size-4" /> Add a critic
            </Button>
          )}
        </li>
        <Handoff label="then the writer takes over" />
        <li>
          <RoleCard icon={PenLine} title={`${draft.critic ? 3 : 2} · Writer`} note="Writes the report, citing only what the researcher found.">
            <Field label="Writer name"><Input value={draft.writer.name} onChange={(e) => set({ writer: { ...draft.writer, name: e.target.value } })} /></Field>
            <Field label="Writer instructions"><Textarea rows={2} maxLength={1500} value={draft.writer.instructions} onChange={(e) => set({ writer: { ...draft.writer, instructions: e.target.value } })} /></Field>
          </RoleCard>
        </li>
      </ol>

      <details className="rounded-md border border-border bg-surface-2 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">The YAML this saves</summary>
        <pre className="mt-2 overflow-x-auto font-mono text-xs">{toYaml(draft)}</pre>
      </details>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="accent" loading={saving}>{submitLabel}</Button>
      </DialogFooter>
    </form>
  );
}

function RoleCard({ icon: Icon, title, note, action, children }: { icon: typeof Search; title: string; note: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border border-border-strong bg-surface p-4">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-9 place-items-center rounded-full bg-primary-soft text-primary-soft-ink"><Icon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-xs text-muted">{note}</p>
        </div>
        {action}
      </div>
      {children}
    </fieldset>
  );
}

function Handoff({ label }: { label: string }) {
  return (
    <li aria-hidden className="flex items-center justify-center gap-2 py-1.5 text-xs text-muted">
      <ArrowDown className="size-4" /> {label}
    </li>
  );
}
