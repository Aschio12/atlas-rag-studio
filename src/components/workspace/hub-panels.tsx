"use client";

import { Bot, Clock4, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AgentList, TemplateGallery } from "@/components/agents/agents-tab";
import { Connectors } from "@/components/imports/connectors";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { UploadDropzone } from "@/components/workspace/upload-dropzone";
import { describe } from "@/lib/api/errors";
import { useAddUrl, useCollections, useRuns } from "@/lib/api/hooks";
import { buildFeed } from "@/lib/feed";
import { timeAgo, truncate } from "@/lib/format";

function ListSkeleton({ label }: { label: string }) {
  return (
    <LoadingRegion label={label} className="flex flex-col gap-2.5">
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </LoadingRegion>
  );
}

// ---- My agents ------------------------------------------------------------------------------

export function AgentsPanel({ workspaceId }: { workspaceId: string }) {
  return (
    <div className="flex flex-col gap-7">
      <AgentList workspaceId={workspaceId} />
      <TemplateGallery workspaceId={workspaceId} />
      <section aria-labelledby="runs-title" className="flex flex-col gap-3">
        <h2 id="runs-title" className="text-sm font-semibold">Recent runs</h2>
        <RunsList workspaceId={workspaceId} />
      </section>
    </div>
  );
}

function RunsList({ workspaceId }: { workspaceId: string }) {
  const runs = useRuns(workspaceId, { limit: 10 });
  if (runs.isPending) return <ListSkeleton label="Loading agent runs" />;
  if (runs.isError) {
    const { message, detail } = describe(runs.error);
    return <ErrorState title="Can't load agent runs" message={message} detail={detail} onRetry={() => runs.refetch()} />;
  }
  if (runs.data.length === 0) {
    return (
      <EmptyState
        icon={<Bot className="size-6" aria-hidden />}
        title="No agent runs yet"
        description="When a question is answered by the agent, or a research job or a team runs, it appears here with every step it took."
      />
    );
  }
  const items = buildFeed({ runs: runs.data }, 10);
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((item) => {
        const run = runs.data.find((r) => `run-${r.id}` === item.id)!;
        return (
          <li key={item.id}>
            <Card className="flex items-center gap-3 p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-ink">
                <Bot aria-hidden className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  <Link href={`/w/${workspaceId}/runs/${run.id}`} className="hover:underline">{truncate(run.question, 90)}</Link>
                </p>
                <p className="text-xs text-muted">
                  {run.kind}
                  {run.route ? ` · ${run.route}` : ""} · {timeAgo(item.at)}
                </p>
              </div>
              <Badge tone={item.tone} dot>
                {item.label}
              </Badge>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

// ---- Import ---------------------------------------------------------------------------------

function AddUrlForm({ workspaceId, collectionId }: { workspaceId: string; collectionId: string }) {
  const add = useAddUrl(workspaceId, collectionId);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="flex flex-col gap-2 sm:flex-row sm:items-start"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^https?:\/\/\S+$/i.test(url.trim())) return setError("Enter a web address starting with http:// or https://");
        setError(null);
        try {
          await add.mutateAsync(url.trim());
          toast.success("Page added. Processing has started.");
          setUrl("");
        } catch (err) {
          setError(describe(err).message);
        }
      }}
    >
      <Field label="Add a web page" error={error} className="flex-1">
        <Input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/policy" />
      </Field>
      <Button type="submit" variant="outline" loading={add.isPending} className="sm:mt-[1.65rem]">
        Add page
      </Button>
    </form>
  );
}

export function ImportPanel({ workspaceId, onNewProject }: { workspaceId: string; onNewProject: () => void }) {
  const projects = useCollections(workspaceId);
  const [chosen, setChosen] = useState<string>("");
  const selected = chosen || projects.data?.[0]?.id || "";

  if (projects.isPending) return <ListSkeleton label="Loading projects" />;
  if (projects.isError) return <ErrorState title="Can't load projects" message={describe(projects.error).message} onRetry={() => projects.refetch()} />;
  if (projects.data.length === 0) {
    return (
      <EmptyState
        icon={<Clock4 className="size-6" aria-hidden />}
        title="Create a project first"
        description="Documents are imported into a project."
        action={
          <Button variant="accent" onClick={onNewProject}>
            <Plus aria-hidden className="size-4" /> New project
          </Button>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Field label="Import into" className="max-w-sm">
        <Select value={selected} onChange={(e) => setChosen(e.target.value)}>
          {projects.data.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <UploadDropzone key={selected} workspaceId={workspaceId} collectionId={selected} />
      <AddUrlForm key={`url-${selected}`} workspaceId={workspaceId} collectionId={selected} />
      <Connectors workspaceId={workspaceId} projects={projects.data} />
      <p className="text-xs text-muted">
        Imported files appear in <Link className="text-primary underline" href={`/w/${workspaceId}/projects/${selected}`}>the project</Link> as they are processed.
      </p>
    </div>
  );
}

