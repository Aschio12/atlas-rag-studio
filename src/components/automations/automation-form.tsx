"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import type { AutomationBody } from "@/lib/api/types";
import { DAYS, describeSchedule, fromCron, HOURLY_CHOICES, toCron, type Schedule } from "@/lib/cron";

export type Choice = { id: string; name: string };
export type Existing = { name: string; enabled: boolean; trigger: Record<string, unknown>; action: Record<string, unknown> };

type TriggerType = "schedule" | "new_document" | "webhook";
type ActionType = "run_agent" | "post_summary" | "refresh_source";
type Channel = "slack" | "webhook" | "email";

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const text = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);

/** When something happens, do something (Phase 9.4). */
export function AutomationForm({
  initial,
  agents,
  collections,
  sources,
  emailEnabled,
  saving,
  error,
  onSubmit,
  onCancel,
}: {
  initial?: Existing;
  agents: Choice[];
  collections: Choice[];
  sources: Choice[];
  emailEnabled: boolean;
  saving: boolean;
  error: string | null;
  onSubmit: (body: AutomationBody) => void;
  onCancel: () => void;
}) {
  const t = initial?.trigger ?? {};
  const a = initial?.action ?? {};
  const [name, setName] = useState(initial?.name ?? "");
  const [triggerType, setTriggerType] = useState<TriggerType>((t.type as TriggerType) ?? "schedule");
  const [schedule, setSchedule] = useState<Schedule>(t.cron ? fromCron(String(t.cron)) : { kind: "weekdays", time: "08:00" });
  const [timezone, setTimezone] = useState(text(t.timezone) || browserZone());
  const [watched, setWatched] = useState(text(t.collection_id));
  const [actionType, setActionType] = useState<ActionType>((a.type as ActionType) ?? "run_agent");
  const [agentId, setAgentId] = useState(text(a.agent_id) || agents[0]?.id || "");
  const [prompt, setPrompt] = useState(text(a.prompt));
  const [channel, setChannel] = useState<Channel>((a.channel as Channel) ?? "slack");
  const [url, setUrl] = useState("");
  const [to, setTo] = useState(text(a.to));
  const [sourceId, setSourceId] = useState(text(a.source_id) || sources[0]?.id || "");
  const [problem, setProblem] = useState<string | null>(null);
  const keptAddress = a.channel === channel ? text(a.url_hint) : "";

  function check(): string | null {
    if (!name.trim()) return "Give the automation a name.";
    if (actionType === "refresh_source") return sourceId ? null : "Choose a connector to refresh.";
    if (!agentId) return "Choose an agent. Make one first if there is none.";
    if (!prompt.trim()) return "Say what the agent should be asked.";
    if (actionType !== "post_summary") return null;
    if (channel === "email") return to.trim() ? null : "Enter the email of a workspace member.";
    return url.trim() || keptAddress ? null : "Enter the address to post to.";
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const found = check();
    setProblem(found);
    if (found) return;
    const trigger =
      triggerType === "schedule"
        ? { type: "schedule" as const, cron: toCron(schedule), timezone: timezone.trim() || "UTC" }
        : triggerType === "new_document"
          ? { type: "new_document" as const, collection_id: watched || null }
          : { type: "webhook" as const };
    const action =
      actionType === "refresh_source"
        ? { type: "refresh_source" as const, source_id: sourceId }
        : actionType === "run_agent"
          ? { type: "run_agent" as const, agent_id: agentId, prompt: prompt.trim() }
          : {
              type: "post_summary" as const,
              agent_id: agentId,
              prompt: prompt.trim(),
              channel,
              // an empty address keeps the stored one, which the engine never sends back
              url: channel === "email" ? null : url.trim() || null,
              to: channel === "email" ? to.trim() : null,
            };
    onSubmit({ name: name.trim(), enabled: initial?.enabled ?? true, trigger, action });
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      {problem || error ? <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{problem ?? error}</p> : null}
      <Field label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Morning digest" />
      </Field>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-semibold">When</legend>
        <Field label="Trigger">
          <Select value={triggerType} onChange={(e) => setTriggerType(e.target.value as TriggerType)}>
            <option value="schedule">On a schedule</option>
            <option value="new_document">A new document is ready</option>
            <option value="webhook">Another system calls a webhook</option>
          </Select>
        </Field>
        {triggerType === "schedule" ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Repeats">
                <Select
                  value={schedule.kind}
                  onChange={(e) => {
                    const kind = e.target.value as Schedule["kind"];
                    const time = "time" in schedule ? schedule.time : "08:00";
                    setSchedule(kind === "hourly" ? { kind, every: 1 } : kind === "weekly" ? { kind, day: 1, time } : kind === "custom" ? { kind, cron: toCron(schedule) } : { kind, time });
                  }}
                >
                  <option value="hourly">Every few hours</option>
                  <option value="daily">Every day</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekly">Once a week</option>
                  <option value="custom">Custom (cron)</option>
                </Select>
              </Field>
              {schedule.kind === "hourly" ? (
                <Field label="Hours apart">
                  <Select value={String(schedule.every)} onChange={(e) => setSchedule({ kind: "hourly", every: Number(e.target.value) })}>
                    {HOURLY_CHOICES.map((n) => <option key={n} value={n}>{n}</option>)}
                  </Select>
                </Field>
              ) : null}
              {schedule.kind === "weekly" ? (
                <Field label="Day">
                  <Select value={String(schedule.day)} onChange={(e) => setSchedule({ ...schedule, day: Number(e.target.value) })}>
                    {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </Select>
                </Field>
              ) : null}
              {"time" in schedule ? (
                <Field label="Time">
                  <Input type="time" value={schedule.time} onChange={(e) => setSchedule({ ...schedule, time: e.target.value })} />
                </Field>
              ) : null}
              {schedule.kind === "custom" ? (
                <Field label="Cron" hint="minute hour day month weekday">
                  <Input value={schedule.cron} onChange={(e) => setSchedule({ kind: "custom", cron: e.target.value })} className="font-mono" />
                </Field>
              ) : null}
              <Field label="Time zone">
                <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </Field>
            </div>
            <p className="text-xs text-muted" role="status">{describeSchedule(toCron(schedule), timezone || "UTC")}</p>
          </>
        ) : triggerType === "new_document" ? (
          <Field label="In which project" hint="Documents that arrive close together are handled in one run.">
            <Select value={watched} onChange={(e) => setWatched(e.target.value)}>
              <option value="">Any project</option>
              {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        ) : (
          <p className="text-sm text-muted">You get an address and a secret when you save. The secret is shown once.</p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-lg border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Then</legend>
        <Field label="Action">
          <Select value={actionType} onChange={(e) => setActionType(e.target.value as ActionType)}>
            <option value="run_agent">Ask an agent and keep the answer</option>
            <option value="post_summary">Ask an agent and send the answer</option>
            <option value="refresh_source">Refresh a connector</option>
          </Select>
        </Field>
        {actionType === "refresh_source" ? (
          <Field label="Connector" hint={sources.length ? undefined : "There are none yet. Add one under Import."}>
            <Select value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        ) : (
          <>
            <Field label="Agent" hint={agents.length ? undefined : "There are none yet. Make one under My agents."}>
              <Select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                {agents.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
            </Field>
            <Field label="Question for the agent">
              <Textarea rows={3} maxLength={2000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Summarise what changed in our policies." />
            </Field>
          </>
        )}
        {actionType === "post_summary" ? (
          <>
            <Field label="Send to">
              <Select value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
                <option value="slack">Slack (incoming webhook)</option>
                <option value="webhook">Another webhook (JSON)</option>
                <option value="email" disabled={!emailEnabled}>Email{emailEnabled ? "" : " (not set up on this server)"}</option>
              </Select>
            </Field>
            {channel === "email" ? (
              <Field label="Member's email" hint="Email only goes to members of this workspace.">
                <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} />
              </Field>
            ) : (
              <Field label="Address to post to" hint={keptAddress ? `Leave empty to keep ${keptAddress}` : "A public https address. It is stored and never shown again."}>
                <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.slack.com/services/…" autoComplete="off" />
              </Field>
            )}
          </>
        ) : null}
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="accent" loading={saving}>{initial ? "Save changes" : "Create automation"}</Button>
      </DialogFooter>
    </form>
  );
}
