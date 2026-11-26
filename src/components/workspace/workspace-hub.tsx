"use client";

import { Bot, Plus, Settings, Star, Upload, Users, Zap } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { DeleteProjectDialog } from "@/components/workspace/delete-project-dialog";
import { AutomationsTab } from "@/components/automations/automations-tab";
import { TeamsTab } from "@/components/teams/teams-tab";
import { AgentsPanel, ImportPanel } from "@/components/workspace/hub-panels";
import { NewProjectDialog } from "@/components/workspace/new-project-dialog";
import { ProjectList } from "@/components/workspace/project-list";
import { describe } from "@/lib/api/errors";
import { useCollections, useRenameWorkspace, useWorkspaces } from "@/lib/api/hooks";
import type { Collection } from "@/lib/api/types";
import { useStoredValue } from "@/lib/use-stored";
import { cn } from "@/lib/utils";
import { nameError } from "@/lib/validation";

export const HUB_TABS = ["agents", "teams", "automations", "import"] as const;
export type HubTab = (typeof HUB_TABS)[number];

const TAB_CARDS: { value: HubTab; label: string; icon: typeof Bot }[] = [
  { value: "agents", label: "My agents", icon: Bot },
  { value: "teams", label: "AI teams", icon: Users },
  { value: "automations", label: "Automations", icon: Zap },
  { value: "import", label: "Import", icon: Upload },
];

export function parseTab(value: string | null): HubTab {
  return (HUB_TABS as readonly string[]).includes(value ?? "") ? (value as HubTab) : "agents";
}

function RenameDialog({ workspaceId, current, open, onClose }: { workspaceId: string; current: string; open: boolean; onClose: () => void }) {
  const rename = useRenameWorkspace(workspaceId);
  const [name, setName] = useState(current);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent title="Workspace settings" description="Rename the workspace. Everyone in it sees the new name.">
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            const problem = nameError(name, "name");
            if (problem) return setError(problem);
            setError(null);
            try {
              await rename.mutateAsync(name.trim());
              toast.success("Workspace renamed");
              onClose();
            } catch (err) {
              setError(describe(err).message);
            }
          }}
          className="flex flex-col gap-4"
        >
          <Field label="Name" error={error}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="accent" loading={rename.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The workspace page (7.6): four tabs for agents, teams, automations and import, then the projects. */
export function WorkspaceHub({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const tab = parseTab(useSearchParams().get("tab"));
  const workspaces = useWorkspaces();
  const projects = useCollections(workspaceId);
  const workspace = workspaces.data?.find((w) => w.id === workspaceId);
  const [favourite, setFavourite] = useStoredValue(`atlas.favourite.${workspaceId}`, "no");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState<Collection | null>(null);
  const starred = favourite === "yes";

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-surface-2 px-5 py-4">
        <h1 className="text-2xl font-semibold tracking-tight">{workspace?.name ?? "Workspace"}</h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label={starred ? "Remove from favourites" : "Add to favourites"}
            aria-pressed={starred}
            onClick={() => setFavourite(starred ? "no" : "yes")}
          >
            <Star aria-hidden className={cn("size-4", starred && "fill-accent text-accent-ink")} />
          </Button>
          <Button variant="outline" size="icon" aria-label="Workspace settings" onClick={() => setRenaming(true)}>
            <Settings aria-hidden className="size-4" />
          </Button>
          <Button onClick={() => setCreating(true)}>
            New project <Plus aria-hidden className="size-4" />
          </Button>
        </div>
      </header>

      <Tabs value={tab} onValueChange={(next) => router.replace(`${pathname}?tab=${next}`, { scroll: false })}>
        <TabsList variant="cards" aria-label="Workspace sections">
          {TAB_CARDS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} variant="cards" value={value}>
              <Icon aria-hidden className="size-5 text-primary" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="agents">
          <AgentsPanel workspaceId={workspaceId} />
        </TabsContent>
        <TabsContent value="teams">
          <TeamsTab workspaceId={workspaceId} />
        </TabsContent>
        <TabsContent value="automations">
          <AutomationsTab workspaceId={workspaceId} />
        </TabsContent>
        <TabsContent value="import">
          <ImportPanel workspaceId={workspaceId} onNewProject={() => setCreating(true)} />
        </TabsContent>
      </Tabs>

      <section aria-labelledby="projects-title" className="flex flex-col gap-3">
        <h2 id="projects-title" className="text-sm font-semibold text-muted">
          Projects
        </h2>
        <ProjectList
          workspaceId={workspaceId}
          projects={projects.data}
          loading={projects.isPending}
          error={projects.isError ? describe(projects.error) : null}
          onRetry={() => projects.refetch()}
          onNew={() => setCreating(true)}
          onDelete={setDeleting}
        />
      </section>

      <NewProjectDialog
        workspaceId={workspaceId}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(project) => {
          toast.success(`Created “${project.name}”`);
          router.push(`/w/${workspaceId}/projects/${project.id}`);
        }}
      />
      {workspace ? <RenameDialog key={workspace.name} workspaceId={workspaceId} current={workspace.name} open={renaming} onClose={() => setRenaming(false)} /> : null}
      <DeleteProjectDialog workspaceId={workspaceId} project={deleting} onClose={() => setDeleting(null)} onDeleted={() => toast.success("Project deleted")} />
    </div>
  );
}
