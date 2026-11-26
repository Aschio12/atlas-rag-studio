"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./index";
import type { CollectionCreate, DocumentItem, Job, NewCollection, SearchRequest } from "./types";

const call = <T>(promise: Promise<{ data?: T; error?: unknown; response: Response }>) =>
  unwrap<T>(promise, api.baseUrl);

/** Query keys in one place, so a mutation can say exactly which lists it makes stale. */
export const keys = {
  conversations: (ws: string) => ["workspaces", ws, "conversations"] as const,
  conversation: (ws: string, id: string, trace: boolean) => ["workspaces", ws, "conversations", id, trace ? "trace" : "plain"] as const,
  parsed: (ws: string, cid: string, doc: string) => ["workspaces", ws, "documents", doc, "parsed", cid] as const,
  chunks: (ws: string, doc: string) => ["workspaces", ws, "documents", doc, "chunks"] as const,
  run: (ws: string, id: string) => ["workspaces", ws, "run", id] as const,
  evalSets: (ws: string) => ["workspaces", ws, "eval-sets"] as const,
  graph: (ws: string, cid: string) => ["workspaces", ws, "graph", cid] as const,
  workspaces: ["workspaces"] as const,
  collections: (ws: string) => ["workspaces", ws, "collections"] as const,
  collection: (ws: string, id: string) => ["workspaces", ws, "collections", id] as const,
  documents: (ws: string, cid: string) => ["workspaces", ws, "collections", cid, "documents"] as const,
  sources: (ws: string, cid: string) => ["workspaces", ws, "collections", cid, "sources"] as const,
  jobs: (ws: string) => ["workspaces", ws, "jobs"] as const,
  runs: (ws: string) => ["workspaces", ws, "runs"] as const,
  teams: (ws: string) => ["workspaces", ws, "teams"] as const,
  teamTemplate: (ws: string) => ["workspaces", ws, "teams", "template"] as const,
  evalRuns: (ws: string) => ["workspaces", ws, "eval-runs"] as const,
};

/** Is any of these still being worked on? Then it is worth asking again soon. */
export const documentsBusy = (docs: DocumentItem[] | undefined) =>
  !!docs?.some((d) => d.status === "pending" || d.status === "processing");
export const jobsBusy = (jobs: Job[] | undefined) => !!jobs?.some((j) => j.state !== "done" && j.state !== "failed");

const POLL_MS = 2500;

// ---- workspaces -----------------------------------------------------------------------------

export function useWorkspaces() {
  return useQuery({
    queryKey: keys.workspaces,
    queryFn: async () => (await call(api.client.GET("/v1/workspaces", { params: { query: { limit: 100 } } }))).items,
  });
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => call(api.client.POST("/v1/workspaces", { body: { name } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  });
}

export function useRenameWorkspace(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      call(api.client.PATCH("/v1/workspaces/{workspace_id}", { params: { path: { workspace_id: workspaceId } }, body: { name } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.workspaces }),
  });
}

// ---- projects (collections) -----------------------------------------------------------------

export function useCollections(workspaceId: string) {
  return useQuery({
    queryKey: keys.collections(workspaceId),
    queryFn: async () =>
      (
        await call(
          api.client.GET("/v1/workspaces/{workspace_id}/collections", {
            params: { path: { workspace_id: workspaceId }, query: { limit: 100 } },
          }),
        )
      ).items,
  });
}

export function useCollection(workspaceId: string, collectionId: string) {
  return useQuery({
    queryKey: keys.collection(workspaceId, collectionId),
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId } },
        }),
      ),
  });
}

export function useCreateCollection(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: NewCollection) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/collections", { params: { path: { workspace_id: workspaceId } }, body: body as CollectionCreate })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.collections(workspaceId) }),
  });
}

export function useDeleteCollection(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (collectionId: string) =>
      call(
        api.client.DELETE("/v1/workspaces/{workspace_id}/collections/{collection_id}", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId } },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.collections(workspaceId) }),
  });
}

// ---- documents ------------------------------------------------------------------------------

export function useDocuments(workspaceId: string, collectionId: string) {
  return useQuery({
    queryKey: keys.documents(workspaceId, collectionId),
    queryFn: async () =>
      (
        await call(
          api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents", {
            params: { path: { workspace_id: workspaceId, collection_id: collectionId }, query: { limit: 100 } },
          }),
        )
      ).items,
    refetchInterval: (query) => (documentsBusy(query.state.data) ? POLL_MS : false),
  });
}

function afterDocumentChange(qc: ReturnType<typeof useQueryClient>, workspaceId: string) {
  // Keys nest: refreshing the project list (for the files count on its cards) also refreshes every
  // project's documents, so they are not listed separately.
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.collections(workspaceId) }),
    qc.invalidateQueries({ queryKey: keys.jobs(workspaceId) }),
  ]);
}

/** The multipart body of an upload. */
export function uploadForm(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

export function useUploadDocument(workspaceId: string, collectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) =>
      call(
        api.client.POST("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId } },
          // the real body is the form below; the typed body only has to satisfy the schema
          body: { file: "" },
          bodySerializer: () => uploadForm(file),
        }),
      ),
    onSuccess: () => afterDocumentChange(qc, workspaceId),
  });
}

export function useAddUrl(workspaceId: string, collectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (url: string) =>
      call(
        api.client.POST("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents/url", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId } },
          body: { url },
        }),
      ),
    onSuccess: () => afterDocumentChange(qc, workspaceId),
  });
}

export function useDeleteDocument(workspaceId: string, collectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (documentId: string) =>
      call(
        api.client.DELETE("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents/{document_id}", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, document_id: documentId } },
        }),
      ),
    onSuccess: () => afterDocumentChange(qc, workspaceId),
  });
}

// ---- sources, jobs, runs, teams, evaluations ------------------------------------------------

export function useSources(workspaceId: string, collectionId: string | null) {
  return useQuery({
    queryKey: keys.sources(workspaceId, collectionId ?? "none"),
    enabled: !!collectionId,
    queryFn: async () =>
      (
        await call(
          api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/sources", {
            params: { path: { workspace_id: workspaceId, collection_id: collectionId! } },
          }),
        )
      ).items,
  });
}

export function useJobs(workspaceId: string, limit = 50) {
  return useQuery({
    queryKey: [...keys.jobs(workspaceId), limit],
    queryFn: async () =>
      (
        await call(
          api.client.GET("/v1/workspaces/{workspace_id}/jobs", {
            params: { path: { workspace_id: workspaceId }, query: { limit } },
          }),
        )
      ).items,
    refetchInterval: (query) => (jobsBusy(query.state.data) ? POLL_MS : 30_000),
  });
}

export function useRetryJob(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/jobs/{job_id}/retry", { params: { path: { workspace_id: workspaceId, job_id: jobId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.jobs(workspaceId) }),
  });
}

export function useRuns(workspaceId: string, opts: { kind?: string; limit?: number } = {}) {
  return useQuery({
    queryKey: [...keys.runs(workspaceId), opts.kind ?? "all", opts.limit ?? 20],
    queryFn: async () =>
      (
        await call(
          api.client.GET("/v1/workspaces/{workspace_id}/runs", {
            params: { path: { workspace_id: workspaceId }, query: { kind: opts.kind, limit: opts.limit ?? 20 } },
          }),
        )
      ).items,
    refetchInterval: (query) => (query.state.data?.some((r) => r.status === "running") ? POLL_MS : 30_000),
  });
}

export function useTeams(workspaceId: string) {
  return useQuery({
    queryKey: keys.teams(workspaceId),
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/teams", { params: { path: { workspace_id: workspaceId } } })),
  });
}

export function useTeamTemplate(workspaceId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.teamTemplate(workspaceId),
    enabled,
    staleTime: Infinity,
    // the engine's schema leaves this response untyped; it is {"yaml": "<an example team>"}
    queryFn: async () =>
      (await call(
        api.client.GET("/v1/workspaces/{workspace_id}/teams/template", { params: { path: { workspace_id: workspaceId } } }),
      )) as { yaml: string },
  });
}

export function useCreateTeam(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (yaml: string) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/teams", { params: { path: { workspace_id: workspaceId } }, body: { yaml } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.teams(workspaceId) }),
  });
}

export function useDeleteTeam(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (teamId: string) =>
      call(api.client.DELETE("/v1/workspaces/{workspace_id}/teams/{team_id}", { params: { path: { workspace_id: workspaceId, team_id: teamId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.teams(workspaceId) }),
  });
}

export function useEvalRuns(workspaceId: string, limit = 10) {
  return useQuery({
    queryKey: [...keys.evalRuns(workspaceId), limit],
    queryFn: () =>
      call(api.client.GET("/v1/workspaces/{workspace_id}/eval/runs", { params: { path: { workspace_id: workspaceId }, query: { limit } } })),
  });
}

export function useSyncSource(workspaceId: string, collectionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sourceId: string) =>
      call(
        api.client.POST("/v1/workspaces/{workspace_id}/collections/{collection_id}/sources/{source_id}/sync", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, source_id: sourceId } },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.sources(workspaceId, collectionId) }),
  });
}

export function useCancelRun(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/runs/{run_id}/cancel", { params: { path: { workspace_id: workspaceId, run_id: runId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.runs(workspaceId) }),
  });
}


// ---- documents: the parsed text and the chunks (citations, preview, chunk browser) -----------

export function useDocument(workspaceId: string, collectionId: string, documentId: string) {
  return useQuery({
    queryKey: [...keys.documents(workspaceId, collectionId), documentId],
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents/{document_id}", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, document_id: documentId } },
        }),
      ),
  });
}

/** The parsed text with its page map and headings: what citations' character offsets index into. */
export function useParsed(workspaceId: string, collectionId: string, documentId: string, enabled = true) {
  return useQuery({
    queryKey: keys.parsed(workspaceId, collectionId, documentId),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents/{document_id}/parsed", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, document_id: documentId } },
        }),
      ),
  });
}

export function useChunks(
  workspaceId: string,
  collectionId: string,
  documentId: string,
  opts: { kind?: "chunk" | "parent" | "child"; limit?: number; offset?: number } = {},
) {
  const { kind, limit = 20, offset = 0 } = opts;
  return useQuery({
    queryKey: [...keys.chunks(workspaceId, documentId), kind ?? "all", limit, offset],
    placeholderData: (previous) => previous,
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/documents/{document_id}/chunks", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, document_id: documentId }, query: { kind, limit, offset } },
        }),
      ),
  });
}

// ---- conversations ----------------------------------------------------------------------------

export function useConversations(workspaceId: string) {
  return useQuery({
    queryKey: keys.conversations(workspaceId),
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/conversations", { params: { path: { workspace_id: workspaceId }, query: { limit: 100 } } })),
  });
}

/** One conversation. `trace` also fetches each answer's retrieval trace (large: only for the inspector). */
export function useConversation(workspaceId: string, conversationId: string | null, opts: { trace?: boolean } = {}) {
  const trace = !!opts.trace;
  return useQuery({
    queryKey: keys.conversation(workspaceId, conversationId ?? "none", trace),
    enabled: !!conversationId,
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/conversations/{conversation_id}", {
          params: { path: { workspace_id: workspaceId, conversation_id: conversationId! }, query: { include_trace: trace } },
        }),
      ),
  });
}

export function useCreateConversation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(api.client.POST("/v1/workspaces/{workspace_id}/conversations", { params: { path: { workspace_id: workspaceId } }, body: {} })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations(workspaceId) }),
  });
}

export function useRenameConversation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      call(api.client.PATCH("/v1/workspaces/{workspace_id}/conversations/{conversation_id}", { params: { path: { workspace_id: workspaceId, conversation_id: id } }, body: { title } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations(workspaceId) }),
  });
}

export function useDeleteConversation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      call(api.client.DELETE("/v1/workspaces/{workspace_id}/conversations/{conversation_id}", { params: { path: { workspace_id: workspaceId, conversation_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations(workspaceId) }),
  });
}

export function useMessageFeedback(workspaceId: string, conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, value }: { messageId: string; value: -1 | 0 | 1 }) =>
      call(
        api.client.POST("/v1/workspaces/{workspace_id}/conversations/{conversation_id}/messages/{message_id}/feedback", {
          params: { path: { workspace_id: workspaceId, conversation_id: conversationId, message_id: messageId } },
          body: { value },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId, "conversations", conversationId] }),
  });
}

// ---- reporting a bad answer into the evaluation queue ------------------------------------------

export function useEvalSets(workspaceId: string, enabled = true) {
  return useQuery({
    queryKey: keys.evalSets(workspaceId),
    enabled,
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/eval/sets", { params: { path: { workspace_id: workspaceId } } })),
  });
}

export function useCreateEvalSet(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description?: string }) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/eval/sets", { params: { path: { workspace_id: workspaceId } }, body: { name: input.name, description: input.description ?? "" } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.evalSets(workspaceId) }),
  });
}

export type PromoteInput = {
  setId: string;
  messageId: string;
  answerable: boolean;
  evidence: { document: string; contains: string }[];
  reference: string;
};

export function usePromoteAnswer(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PromoteInput) =>
      call(
        api.client.POST("/v1/workspaces/{workspace_id}/eval/sets/{set_id}/promote", {
          params: { path: { workspace_id: workspaceId, set_id: input.setId } },
          body: { message_id: input.messageId, answerable: input.answerable, evidence: input.evidence, reference: input.reference, tag: "reported" },
        }),
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.evalSets(workspaceId) }),
  });
}

// ---- runs (the agent's steps), search (the inspector's re-run) and the knowledge graph ---------

export function useRun(workspaceId: string, runId: string | null, opts: { live?: boolean } = {}) {
  return useQuery({
    queryKey: keys.run(workspaceId, runId ?? "none"),
    enabled: !!runId,
    // with `live`, look again every couple of seconds until the run has ended
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return opts.live && (status === "running" || status === "queued") ? 2000 : false;
    },
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/runs/{run_id}", { params: { path: { workspace_id: workspaceId, run_id: runId! } } })),
  });
}

/** Search again with other options, without saving it, to compare with an answer's retrieval. */
export function useRerunSearch(workspaceId: string) {
  return useMutation({
    mutationFn: (body: SearchRequest) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/search", { params: { path: { workspace_id: workspaceId } }, body: { ...body, record: false } })),
  });
}

export function useGraphSummary(workspaceId: string, collectionId: string) {
  return useQuery({
    queryKey: [...keys.graph(workspaceId, collectionId), "summary"],
    queryFn: () =>
      call(api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/graph", { params: { path: { workspace_id: workspaceId, collection_id: collectionId } } })),
  });
}

export function useGraphEntities(workspaceId: string, collectionId: string, q: string) {
  return useQuery({
    queryKey: [...keys.graph(workspaceId, collectionId), "entities", q],
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/graph/entities", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId }, query: { q: q || undefined, limit: 30 } },
        }),
      ),
  });
}

/** One entity with its relations and the passages that mention it. */
export function entityQuery(workspaceId: string, collectionId: string, entityId: string) {
  return {
    queryKey: [...keys.graph(workspaceId, collectionId), "entity", entityId] as const,
    staleTime: 5 * 60_000,
    queryFn: () =>
      call(
        api.client.GET("/v1/workspaces/{workspace_id}/collections/{collection_id}/graph/entities/{entity_id}", {
          params: { path: { workspace_id: workspaceId, collection_id: collectionId, entity_id: entityId } },
        }),
      ),
  };
}

export function useEntity(workspaceId: string, collectionId: string, entityId: string | null) {
  return useQuery({ ...entityQuery(workspaceId, collectionId, entityId ?? "none"), enabled: !!entityId });
}
