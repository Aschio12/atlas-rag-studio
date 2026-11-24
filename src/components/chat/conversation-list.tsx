"use client";

import { MessageSquare, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { useConversations, useDeleteConversation } from "@/lib/api/hooks";
import { timeAgo, truncate } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Past conversations, newest first, with a button to start a new one. A conversation is only
 * created when its first question is sent, so "New chat" never leaves an empty one behind. */
export function ConversationList({
  workspaceId,
  activeId,
  onSelect,
  onNew,
  className,
}: {
  workspaceId: string;
  activeId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  className?: string;
}) {
  const conversations = useConversations(workspaceId);
  const remove = useDeleteConversation(workspaceId);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const items = [...(conversations.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <nav aria-label="Conversations" className={cn("flex min-h-0 flex-col gap-2", className)}>
      <Button variant="outline" onClick={onNew} className="justify-start">
        <Plus aria-hidden className="size-4" /> New chat
      </Button>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {conversations.isPending ? (
          <div className="flex flex-col gap-2 p-1" role="status" aria-label="Loading conversations">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}
          </div>
        ) : conversations.isError ? (
          <p role="alert" className="p-2 text-sm text-danger">
            Could not load conversations. <button className="underline" onClick={() => conversations.refetch()}>Try again</button>
          </p>
        ) : items.length === 0 ? (
          <p className="p-2 text-sm text-muted">Your conversations will show up here.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {items.map((c) => {
              const title = c.title.trim() || "New chat";
              return (
                <li key={c.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSelect(c.id)}
                    aria-current={c.id === activeId ? "page" : undefined}
                    className={cn(
                      "flex w-full items-start gap-2 rounded-md px-2.5 py-2 pr-9 text-left transition-colors",
                      c.id === activeId ? "bg-primary-soft text-primary-soft-ink" : "hover:bg-surface-3",
                    )}
                  >
                    <MessageSquare aria-hidden className="mt-0.5 size-4 shrink-0 opacity-70" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{truncate(title, 48)}</span>
                      <span className="block text-xs text-muted">{timeAgo(c.updated_at)}</span>
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${title}`}
                    onClick={() => setDeleting({ id: c.id, title })}
                    className="absolute top-1.5 right-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 aria-hidden className="size-3.5" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={!!deleting}
        title="Delete this conversation?"
        description={deleting ? `“${truncate(deleting.title, 60)}” and its answers will be removed. This can't be undone.` : ""}
        confirmLabel="Delete"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          if (deleting.id === activeId) onNew();
          toast.success("Conversation deleted");
          setDeleting(null);
        }}
      />
    </nav>
  );
}

