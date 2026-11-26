"use client";

import { Brain, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useAddFact, useDeleteFact, useMemory, useUpdateFact } from "@/lib/api/agent-hooks";
import { describe } from "@/lib/api/errors";
import { useWorkspaces } from "@/lib/api/hooks";
import type { MemoryFact } from "@/lib/api/types";
import { timeAgo, truncate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** What the assistant remembers (Phase 9.5): facts people wrote, which they can change, switch
 * off or delete. Every enabled fact is told to it in every conversation of the workspace. */
export function MemoryPage({ workspaceId }: { workspaceId: string }) {
  const facts = useMemory(workspaceId);
  const role = useWorkspaces().data?.find((w) => w.id === workspaceId)?.role;
  const canEdit = !!role && role !== "viewer";
  const add = useAddFact(workspaceId);
  const update = useUpdateFact(workspaceId);
  const remove = useDeleteFact(workspaceId);
  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState<MemoryFact | null>(null);
  const failed = (e: unknown) => toast.error(describe(e).message);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title="Memory" description="Facts every agent and chat in this workspace is told. Nothing is remembered unless someone writes it here." />
      {canEdit ? (
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            add.mutate(text.trim(), { onSuccess: () => setText(""), onError: failed });
          }}
        >
          <Input aria-label="A new fact" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Our fiscal year starts in April." className="flex-1" />
          <Button type="submit" variant="accent" loading={add.isPending} disabled={!text.trim()}>
            <Plus aria-hidden className="size-4" /> Remember
          </Button>
        </form>
      ) : null}
      {facts.isPending ? (
        <LoadingRegion label="Loading memory" className="flex flex-col gap-2"><Skeleton className="h-14" /><Skeleton className="h-14" /></LoadingRegion>
      ) : facts.isError ? (
        <ErrorState title="Can't load memory" message={describe(facts.error).message} onRetry={() => facts.refetch()} />
      ) : facts.data.length === 0 ? (
        <EmptyState icon={<Brain className="size-6" aria-hidden />} title="Nothing remembered yet" description="Add things like the language to answer in, or what your team calls its products." />
      ) : (
        <ul aria-label="Remembered facts" className="flex flex-col gap-2">
          {facts.data.map((fact) => (
            <li key={fact.id}>
              <FactRow
                fact={fact}
                canEdit={canEdit}
                onToggle={() => update.mutate({ id: fact.id, enabled: !fact.enabled }, { onError: failed })}
                onSave={(next, done) => update.mutate({ id: fact.id, text: next }, { onSuccess: done, onError: failed })}
                onDelete={() => setDeleting(fact)}
              />
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Forget this fact?"
        description={deleting ? `“${truncate(deleting.text, 120)}” will be removed. To stop using it for a while, switch it off instead.` : ""}
        confirmLabel="Forget it"
        onClose={() => setDeleting(null)}
        onConfirm={() => remove.mutateAsync(deleting!.id)}
      />
    </div>
  );
}

function FactRow({ fact, canEdit, onToggle, onSave, onDelete }: { fact: MemoryFact; canEdit: boolean; onToggle: () => void; onSave: (text: string, done: () => void) => void; onDelete: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  return (
    <Card className="flex items-center gap-3 p-3.5">
      <input type="checkbox" role="switch" aria-label={`Use: ${truncate(fact.text, 60)}`} checked={fact.enabled} disabled={!canEdit} onChange={onToggle} className="size-4 accent-[var(--primary)]" />
      {editing === null ? (
        <>
          <div className="min-w-0 flex-1">
            <p className={cn("text-sm break-words", !fact.enabled && "text-faint line-through")}>{fact.text}</p>
            <p className="text-xs text-muted">Updated {timeAgo(fact.updated_at)}{fact.enabled ? "" : " · switched off"}</p>
          </div>
          {canEdit ? (
            <>
              <Button variant="ghost" size="icon-sm" aria-label={`Edit: ${truncate(fact.text, 60)}`} onClick={() => setEditing(fact.text)}><Pencil aria-hidden className="size-4" /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Forget: ${truncate(fact.text, 60)}`} onClick={onDelete}><Trash2 aria-hidden className="size-4" /></Button>
            </>
          ) : null}
        </>
      ) : (
        <form
          className="flex flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (editing.trim()) onSave(editing.trim(), () => setEditing(null));
          }}
        >
          <Input autoFocus aria-label="Fact" maxLength={500} value={editing} onChange={(e) => setEditing(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditing(null)} className="flex-1" />
          <Button type="submit" variant="outline" size="icon" aria-label="Save the fact"><Check aria-hidden className="size-4" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Cancel editing" onClick={() => setEditing(null)}><X aria-hidden className="size-4" /></Button>
        </form>
      )}
    </Card>
  );
}
