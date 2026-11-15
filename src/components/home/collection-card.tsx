import { Network } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { Collection } from "@/lib/api/types";
import { plural } from "@/lib/format";
import { STRATEGY_LABEL, type Strategy } from "@/lib/templates";
import { ProjectIcon } from "@/components/workspace/project-icon";

/** One project on the home page: its name, a line about it and how many files it holds. */
export function CollectionCard({ workspaceId, project }: { workspaceId: string; project: Collection }) {
  const graph = (project.graph as { enabled?: boolean } | undefined)?.enabled;
  return (
    <Link
      href={`/w/${workspaceId}/projects/${project.id}`}
      className="group block rounded-lg focus-visible:outline-offset-4"
    >
      <Card interactive className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <ProjectIcon name={project.name} />
          <Badge>{plural(project.document_count, "file")}</Badge>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold tracking-tight group-hover:text-primary">{project.name}</h3>
          <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">{project.description || "No description yet."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="outline">{STRATEGY_LABEL[project.chunking_strategy as Strategy] ?? project.chunking_strategy}</Badge>
          {graph ? (
            <Badge tone="violet">
              <Network aria-hidden className="size-3" /> Graph
            </Badge>
          ) : null}
        </div>
      </Card>
    </Link>
  );
}
