"use client";

import { BookOpenCheck, Bot, ConciergeBell, FileSearch, FlaskConical, LifeBuoy, Plus, Scale, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { useAgents, useAgentTemplates, useCloneTemplate } from "@/lib/api/agent-hooks";
import { describe } from "@/lib/api/errors";
import { plural } from "@/lib/format";

const ICONS: Record<string, LucideIcon> = {
  "support-bot": LifeBuoy,
  "research-assistant": FlaskConical,
  "docs-qa": FileSearch,
  "contract-reviewer": Scale,
  "hotel-concierge": ConciergeBell,
};

const STRATEGY: Record<string, string> = { auto: "Auto", simple: "Simple", agent: "Agent" };

/** The template banner (Phase 9.2): one click makes an agent with sample data to try it on. */
export function TemplateGallery({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const templates = useAgentTemplates(workspaceId);
  const clone = useCloneTemplate(workspaceId);
  if (templates.isError) return <ErrorState title="Can't load templates" message={describe(templates.error).message} onRetry={() => templates.refetch()} />;

  return (
    <section aria-labelledby="gallery-title" className="relative overflow-hidden rounded-xl bg-shell p-5 text-shell-text sm:p-7">
      <div aria-hidden className="orb absolute -top-12 -right-10 size-44 opacity-50" />
      <div className="relative flex flex-col gap-4">
        <div>
          <h2 id="gallery-title" className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            Start with a <span className="text-accent">ready-made agent</span>
            <Sparkles aria-hidden className="size-5 text-accent" />
          </h2>
          <p className="mt-1 max-w-lg text-sm text-shell-muted">One click makes the agent and a project of sample documents, so you can ask it something right away. The samples are made up.</p>
        </div>
        {templates.isPending ? (
          <LoadingRegion label="Loading templates" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-36" />)}
          </LoadingRegion>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {templates.data.map((t) => {
              const Icon = ICONS[t.key] ?? Bot;
              const working = clone.isPending && clone.variables === t.key;
              return (
                <li key={t.key} className="flex flex-col gap-2 rounded-lg border border-shell-border bg-shell-raised p-3.5">
                  <Icon aria-hidden className="size-5 text-accent" />
                  <h3 className="text-sm font-semibold">{t.name}</h3>
                  <p className="flex-1 text-xs text-shell-muted">{t.tagline}</p>
                  <Button
                    variant="accent"
                    size="sm"
                    aria-label={`Use the ${t.name} template`}
                    loading={working}
                    disabled={clone.isPending}
                    onClick={() =>
                      clone.mutate(t.key, {
                        onSuccess: (made) => {
                          toast.success(`Created “${made.agent.name}”`, { description: `${plural(made.documents, "sample document")} are being processed.` });
                          router.push(`/w/${workspaceId}/agents/${made.agent.id}`);
                        },
                        onError: (e) => toast.error("Could not use the template", { description: describe(e).message }),
                      })
                    }
                  >
                    Use template
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function AgentList({ workspaceId }: { workspaceId: string }) {
  const agents = useAgents(workspaceId);
  const create = `/w/${workspaceId}/agents/new`;
  return (
    <section aria-labelledby="agents-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="agents-title" className="text-sm font-semibold">Your agents</h2>
        <Button asChild variant="outline" size="sm">
          <Link href={create}><Plus aria-hidden className="size-4" /> New agent</Link>
        </Button>
      </div>
      {agents.isPending ? (
        <LoadingRegion label="Loading agents" className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-28" /><Skeleton className="h-28" /></LoadingRegion>
      ) : agents.isError ? (
        <ErrorState title="Can't load agents" message={describe(agents.error).message} onRetry={() => agents.refetch()} />
      ) : agents.data.length === 0 ? (
        <EmptyState icon={<BookOpenCheck className="size-6" aria-hidden />} title="No agents yet" description="Build one from scratch, or start from a template above." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {agents.data.map((a) => (
            <li key={a.id}>
              <Card interactive className="relative flex h-full flex-col gap-2 p-4">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden className="orb size-9 shrink-0" />
                  <h3 className="truncate font-medium">
                    <Link href={`/w/${workspaceId}/agents/${a.id}`} className="after:absolute after:inset-0">{a.name}</Link>
                  </h3>
                </div>
                <p className="line-clamp-2 text-sm text-muted">{a.description || "No description."}</p>
                <div className="mt-auto flex flex-wrap gap-1.5">
                  <Badge tone="violet">{STRATEGY[a.config.strategy ?? "auto"]}</Badge>
                  <Badge tone="outline">{a.config.collection_ids?.length ? plural(a.config.collection_ids.length, "project") : "All projects"}</Badge>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
