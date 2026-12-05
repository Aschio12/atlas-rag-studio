"use client";

import { KeyRound, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/chat/code-block";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { API_URL } from "@/lib/api/config";
import { describe } from "@/lib/api/errors";
import { useApiKeyActions, useApiKeys } from "@/lib/api/platform-hooks";
import type { ApiKey } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";

export const mcpCommands = (key = "atlas_sk_…") =>
  `# over HTTP\nclaude mcp add --transport http atlas ${API_URL}/v1/mcp --header "Authorization: Bearer ${key}"\n\n# or over stdio\nATLAS_API_KEY=${key} atlas mcp --url ${API_URL}`;

/** Keys for programs, and how to connect an MCP client with one (Phase 10.7). */
export function ApiKeys({ workspaceId }: { workspaceId: string }) {
  const keys = useApiKeys(workspaceId, true);
  const { create, revoke } = useApiKeyActions(workspaceId);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ApiKey | null>(null);

  return (
    <section aria-labelledby="keys-title" className="flex flex-col gap-3">
      <div>
        <h2 id="keys-title" className="text-sm font-semibold">API keys and MCP</h2>
        <p className="text-sm text-muted">Let another agent search this workspace. A key can only read.</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          create.mutate(name.trim(), {
            onSuccess: (made) => {
              setCreated(made.key);
              setName("");
            },
            onError: (error) => toast.error(describe(error).message),
          });
        }}
      >
        <Input aria-label="Name of the new key" placeholder="Claude on my laptop" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
        <Button type="submit" variant="accent" loading={create.isPending} disabled={!name.trim()}>
          <Plus aria-hidden className="size-4" /> Create key
        </Button>
      </form>
      {keys.isPending ? (
        <Skeleton className="h-14" />
      ) : keys.isError ? (
        <p role="alert" className="text-sm text-danger">{describe(keys.error).message}</p>
      ) : keys.data.length === 0 ? (
        <p className="text-sm text-muted">No keys yet.</p>
      ) : (
        <ul aria-label="API keys" className="flex flex-col gap-2">
          {keys.data.map((k) => (
            <li key={k.id} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-3">
              <KeyRound aria-hidden className="size-4 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{k.name}</p>
                <p className="text-xs text-muted">
                  <code className="font-mono">{k.prefix}…</code> · {k.last_used_at ? `used ${timeAgo(k.last_used_at)}` : "never used"}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label={`Revoke ${k.name}`} onClick={() => setRevoking(k)}>
                <Trash2 aria-hidden className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <CodeBlock lang="shell" code={mcpCommands()} />
      <Dialog open={!!created} onOpenChange={(open) => !open && setCreated(null)}>
        <DialogContent title="Your new key" description="Copy it now. It is not stored in a readable form and will not be shown again." className="w-[min(94vw,40rem)]">
          <CodeBlock lang="key" code={created ?? ""} />
          <CodeBlock lang="shell" code={mcpCommands(created ?? undefined)} />
          <DialogFooter>
            <Button variant="accent" onClick={() => setCreated(null)}>I have copied it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!revoking}
        title={`Revoke “${revoking?.name ?? ""}”?`}
        description="Anything using this key stops working at once."
        confirmLabel="Revoke key"
        onClose={() => setRevoking(null)}
        onConfirm={() => revoke.mutateAsync(revoking!.id)}
      />
    </section>
  );
}
