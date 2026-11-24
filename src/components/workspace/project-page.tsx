"use client";

import { Network, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { toast } from "@/components/ui/toaster";
import { GraphView } from "@/components/graph/graph-view";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteProjectDialog } from "@/components/workspace/delete-project-dialog";
import { DocumentInspector, type InspectedDocument } from "@/components/workspace/document-inspector";
import { DocumentTable } from "@/components/workspace/document-table";
import { ProjectIcon } from "@/components/workspace/project-icon";
import { UploadDropzone } from "@/components/workspace/upload-dropzone";
import { ApiError, describe } from "@/lib/api/errors";
import { useCollection, useDocuments } from "@/lib/api/hooks";
import { formatDate, plural } from "@/lib/format";
import { STRATEGY_LABEL, type Strategy } from "@/lib/templates";

/** One project: what it holds, how it was set up, a place to add documents and the documents' progress. */
export function ProjectPage({ workspaceId, collectionId }: { workspaceId: string; collectionId: string }) {
  const router = useRouter();
  const project = useCollection(workspaceId, collectionId);
  const documents = useDocuments(workspaceId, collectionId);
  const [deleting, setDeleting] = useState(false);
  const [inspected, setInspected] = useState<InspectedDocument | null>(null);

  if (project.isPending) {
    return (
      <LoadingRegion label="Loading the project" className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-lg" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-48 w-full" />
      </LoadingRegion>
    );
  }
  if (project.isError) {
    const gone = project.error instanceof ApiError && project.error.status === 404;
    const { message, detail } = describe(project.error);
    return (
      <div className="mx-auto max-w-xl pt-8">
        <ErrorState
          title={gone ? "This project doesn't exist" : "Can't load this project"}
          message={gone ? "It may have been deleted, or you may not have access to it." : message}
          detail={detail}
          onRetry={gone ? undefined : () => project.refetch()}
        />
        <div className="mt-4 flex justify-center">
          <Button variant="outline" onClick={() => router.replace(`/w/${workspaceId}/projects`)}>
            Back to projects
          </Button>
        </div>
      </div>
    );
  }

  const p = project.data;
  const graph = (p.graph as { enabled?: boolean } | undefined)?.enabled;
  const documentsSection = (
    <section aria-labelledby="docs-title" className="flex flex-col gap-3">
      <h2 id="docs-title" className="text-sm font-semibold text-muted">
        Documents
      </h2>
      {documents.isPending ? (
        <LoadingRegion label="Loading documents" className="flex flex-col gap-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </LoadingRegion>
      ) : documents.isError ? (
        <ErrorState title="Can't load documents" message={describe(documents.error).message} detail={describe(documents.error).detail} onRetry={() => documents.refetch()} />
      ) : documents.data.length === 0 ? (
        <EmptyState title="Nothing here yet" description="Add a file above. It is processed in the background and becomes searchable when it shows as Ready." />
      ) : (
        <DocumentTable workspaceId={workspaceId} collectionId={collectionId} documents={documents.data} onPreview={(d) => setInspected({ id: d.id, title: d.title })} />
      )}
    </section>
  );

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4">
          <ProjectIcon name={p.name} className="size-14" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{p.name}</h1>
            <p className="mt-0.5 text-sm text-muted">{p.description || "No description."}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge>{plural(p.document_count, "file")}</Badge>
              <Badge tone="outline">{STRATEGY_LABEL[p.chunking_strategy as Strategy] ?? p.chunking_strategy}</Badge>
              <Badge tone="outline">{p.embed_model}</Badge>
              {graph ? (
                <Badge tone="violet">
                  <Network aria-hidden className="size-3" /> Graph
                </Badge>
              ) : null}
              <Badge tone="info">Created {formatDate(p.created_at)}</Badge>
            </div>
          </div>
        </div>
        <Button variant="danger" size="sm" onClick={() => setDeleting(true)}>
          <Trash2 aria-hidden className="size-4" /> Delete project
        </Button>
      </header>

      <section aria-labelledby="add-title" className="flex flex-col gap-3">
        <h2 id="add-title" className="text-sm font-semibold text-muted">
          Add documents
        </h2>
        <UploadDropzone workspaceId={workspaceId} collectionId={collectionId} onPreview={setInspected} />
      </section>

      {graph ? (
        <Tabs defaultValue="documents">
          <TabsList aria-label="Project sections">
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="graph">Knowledge graph</TabsTrigger>
          </TabsList>
          <TabsContent value="documents">
            {documentsSection}
          </TabsContent>
          <TabsContent value="graph">
            <GraphView workspaceId={workspaceId} collectionId={collectionId} />
          </TabsContent>
        </Tabs>
      ) : (
        documentsSection
      )}

      <DocumentInspector workspaceId={workspaceId} collectionId={collectionId} document={inspected} onClose={() => setInspected(null)} />

      <DeleteProjectDialog
        workspaceId={workspaceId}
        project={deleting ? p : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          toast.success("Project deleted");
          router.replace(`/w/${workspaceId}/projects`);
        }}
      />
    </div>
  );
}
