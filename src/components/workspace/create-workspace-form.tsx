"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { describe } from "@/lib/api/errors";
import { useCreateWorkspace } from "@/lib/api/hooks";
import type { Workspace } from "@/lib/api/types";
import { nameError } from "@/lib/validation";

/** Asks for a name and makes the workspace. Used in the dialog and on the first-run screen. */
export function CreateWorkspaceForm({
  onCreated,
  onCancel,
  submitLabel = "Create workspace",
}: {
  onCreated: (workspace: Workspace) => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const create = useCreateWorkspace();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = nameError(name, "name");
    if (problem) return setError(problem);
    setError(null);
    try {
      onCreated(await create.mutateAsync(name.trim()));
    } catch (e) {
      setError(describe(e).message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Workspace name" hint="A team, a company or a topic. You can rename it later." error={error}>
        <Input autoFocus value={name} placeholder="Acme Support" onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" variant="accent" loading={create.isPending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
