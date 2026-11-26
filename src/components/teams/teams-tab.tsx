"use client";

import { MoreHorizontal, Play, Plus, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useAgentOptions, useRunTeam, useSaveTeam, useTeam } from "@/lib/api/agent-hooks";
import { describe } from "@/lib/api/errors";
import { useDeleteTeam, useTeams } from "@/lib/api/hooks";
import { teamFrom } from "@/lib/team-config";
import { TeamBuilder } from "./team-builder";

type Ref = { id: string; name: string };

export function TeamsTab({ workspaceId }: { workspaceId: string }) {
  const teams = useTeams(workspaceId);
  const remove = useDeleteTeam(workspaceId);
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [running, setRunning] = useState<Ref | null>(null);
  const [deleting, setDeleting] = useState<Ref | null>(null);
  const newButton = (
    <Button variant="accent" size="sm" onClick={() => setEditing({ id: null })}>
      <Plus aria-hidden className="size-4" /> New team
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">{newButton}</div>
      {teams.isPending ? (
        <LoadingRegion label="Loading teams" className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></LoadingRegion>
      ) : teams.isError ? (
        <ErrorState title="Can't load teams" message={describe(teams.error).message} onRetry={() => teams.refetch()} />
      ) : teams.data.length === 0 ? (
        <EmptyState icon={<Users className="size-6" aria-hidden />} title="No teams yet" description="A team splits a big question between a researcher, a critic and a writer, and shows its working." />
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
                      <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${team.name}`}><MoreHorizontal aria-hidden className="size-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing({ id: team.id })}>Edit…</DropdownMenuItem>
                      <DropdownMenuItem tone="danger" onSelect={() => setDeleting(team)}>Delete…</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="flex flex-wrap items-center gap-1.5 text-muted">
                  {team.roles.map((role, i) => (
                    <span key={role} className="inline-flex items-center gap-1.5">
                      {i > 0 ? <span aria-hidden>→</span> : null}
                      <Badge tone="violet">{role}</Badge>
                    </span>
                  ))}
                </p>
                <Button variant="outline" size="sm" className="mt-auto self-start" onClick={() => setRunning(team)}>
                  <Play aria-hidden className="size-3.5" /> Run on a task
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {editing ? <EditTeam workspaceId={workspaceId} teamId={editing.id} onClose={() => setEditing(null)} /> : null}
      {running ? <RunTeam workspaceId={workspaceId} team={running} onClose={() => setRunning(null)} /> : null}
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

function EditTeam({ workspaceId, teamId, onClose }: { workspaceId: string; teamId: string | null; onClose: () => void }) {
  const team = useTeam(workspaceId, teamId);
  const options = useAgentOptions(workspaceId);
  const save = useSaveTeam(workspaceId);
  const loading = (teamId && team.isPending) || options.isPending;
  const failed = team.isError ? team.error : options.isError ? options.error : null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={teamId ? "Edit team" : "New team"}
        description={teamId ? "Saving rewrites the team's YAML; comments written in it are not kept." : "A researcher, an optional critic and a writer, working from the same documents."}
        className="w-[min(94vw,44rem)]"
      >
        {loading ? (
          <Skeleton className="h-72" />
        ) : failed ? (
          <p role="alert" className="text-sm text-danger">{describe(failed).message}</p>
        ) : (
          <TeamBuilder
            initial={team.data ? teamFrom(team.data.config) : undefined}
            tools={options.data?.tools.map((t) => t.name) ?? []}
            saving={save.isPending}
            error={save.isError ? describe(save.error).message : null}
            submitLabel={teamId ? "Save team" : "Create team"}
            onCancel={onClose}
            onSubmit={(yaml) =>
              save.mutate(
                { id: teamId, yaml },
                {
                  onSuccess: (saved) => {
                    toast.success(`Saved the team “${saved.name}”`);
                    onClose();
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

function RunTeam({ workspaceId, team, onClose }: { workspaceId: string; team: Ref; onClose: () => void }) {
  const router = useRouter();
  const run = useRunTeam(workspaceId);
  const [task, setTask] = useState("");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title={`Run “${team.name}”`} description="The team works in the background. You can watch it and come back later.">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!task.trim()) return;
            run.mutate({ teamId: team.id, task: task.trim() }, { onSuccess: (started) => router.push(`/w/${workspaceId}/runs/${started.run_id}`) });
          }}
        >
          {run.isError ? <p role="alert" className="text-sm font-medium text-danger">{describe(run.error).message}</p> : null}
          <Field label="Task">
            <Textarea rows={4} maxLength={4000} value={task} onChange={(e) => setTask(e.target.value)} placeholder="Write a short report on our refund and billing rules." />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="accent" loading={run.isPending} disabled={!task.trim()}>Start</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
