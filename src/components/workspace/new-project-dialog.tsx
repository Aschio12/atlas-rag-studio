"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { describe } from "@/lib/api/errors";
import { useCreateCollection } from "@/lib/api/hooks";
import type { Collection, NewCollection } from "@/lib/api/types";
import { STRATEGY_LABEL, TEMPLATES, type ProjectTemplate, type Strategy } from "@/lib/templates";
import { nameError } from "@/lib/validation";

const BLANK = "blank";

/** The settings a person chose, as the body the engine expects. Settings left out use its defaults. */
export function projectBody(input: {
  name: string;
  description: string;
  template?: ProjectTemplate;
  strategy?: Strategy;
  graph?: boolean;
}): NewCollection {
  const { template } = input;
  const strategy = input.strategy ?? template?.strategy ?? "recursive";
  const body: NewCollection = { name: input.name.trim(), description: input.description.trim(), chunking_strategy: strategy };
  // a template's sizes belong to its own strategy: if the person picked another, use the defaults
  if (template && strategy === template.strategy) body.chunking_config = template.chunking as NewCollection["chunking_config"];
  if (input.graph ?? template?.graph) body.graph = { enabled: true } as NewCollection["graph"];
  return body;
}

export function NewProjectDialog({
  workspaceId,
  open,
  onOpenChange,
  template,
  onCreated,
}: {
  workspaceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start from this template (the form is filled in; everything stays editable). */
  template?: ProjectTemplate;
  onCreated?: (project: Collection) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New project" description="A project holds documents that are searched and answered from together.">
        {/* keyed by the template so choosing a different one starts the form afresh */}
        <ProjectForm
          key={template?.id ?? BLANK}
          workspaceId={workspaceId}
          initialTemplate={template}
          onCancel={() => onOpenChange(false)}
          onCreated={(project) => {
            onOpenChange(false);
            onCreated?.(project);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({
  workspaceId,
  initialTemplate,
  onCancel,
  onCreated,
}: {
  workspaceId: string;
  initialTemplate?: ProjectTemplate;
  onCancel: () => void;
  onCreated: (project: Collection) => void;
}) {
  const create = useCreateCollection(workspaceId);
  const [templateId, setTemplateId] = useState(initialTemplate?.id ?? BLANK);
  const template = TEMPLATES.find((t) => t.id === templateId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState(initialTemplate?.description ?? "");
  const [strategy, setStrategy] = useState<Strategy>(initialTemplate?.strategy ?? "recursive");
  const [graph, setGraph] = useState(initialTemplate?.graph ?? false);
  const [errors, setErrors] = useState<{ name?: string; form?: string }>({});

  function pickTemplate(id: string) {
    setTemplateId(id);
    const t = TEMPLATES.find((x) => x.id === id);
    if (t) {
      setDescription(t.description);
      setStrategy(t.strategy);
      setGraph(t.graph);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = nameError(name, "name");
    if (problem) return setErrors({ name: problem });
    setErrors({});
    try {
      onCreated(await create.mutateAsync(projectBody({ name, description, template, strategy, graph })));
    } catch (error) {
      setErrors({ form: describe(error).message });
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {errors.form ? (
        <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {errors.form}
        </p>
      ) : null}
      <Field label="Start from" hint="A template fills in the settings that suit that kind of document.">
        <Select value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
          <option value={BLANK}>Blank project</option>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Name" error={errors.name}>
        <Input autoFocus value={name} placeholder="Support handbook" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Description" hint="Optional. Shown on the project's card.">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-20" />
      </Field>
      <Field label="How to cut documents into passages" hint="Fixed once the project exists. Recursive suits most documents.">
        <Select value={strategy} onChange={(e) => setStrategy(e.target.value as Strategy)}>
          {(Object.keys(STRATEGY_LABEL) as Strategy[]).map((s) => (
            <option key={s} value={s}>
              {STRATEGY_LABEL[s]}
            </option>
          ))}
        </Select>
      </Field>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={graph} onChange={(e) => setGraph(e.target.checked)} className="mt-0.5 size-4 accent-[var(--primary)]" />
        <span>
          <span className="font-medium">Build a knowledge graph</span>
          <span className="block text-muted">Finds the people, products and terms in your documents and how they connect. Slower to index.</span>
        </span>
      </label>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="accent" loading={create.isPending}>
          Create project
        </Button>
      </DialogFooter>
    </form>
  );
}
