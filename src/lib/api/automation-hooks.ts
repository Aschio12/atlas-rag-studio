/** Automations and the import hub's connectors (Phase 9). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./index";
import type { AutomationBody, SourceCreate } from "./types";

const call = <T>(promise: Promise<{ data?: T; error?: unknown; response: Response }>) => unwrap<T>(promise, api.baseUrl);
const ws = (workspace_id: string) => ({ params: { path: { workspace_id } } });
const one = (workspace_id: string, automation_id: string) => ({ params: { path: { workspace_id, automation_id } } });

export const automationKeys = {
  all: (w: string) => ["workspaces", w, "automations"] as const,
  runs: (w: string, id: string) => ["workspaces", w, "automations", id, "runs"] as const,
  sources: (w: string) => ["workspaces", w, "all-sources"] as const,
};

export function useAutomations(workspaceId: string) {
  return useQuery({
    queryKey: automationKeys.all(workspaceId),
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/automations", ws(workspaceId))),
  });
}

export function useAutomationOptions(workspaceId: string) {
  return useQuery({
    queryKey: [...automationKeys.all(workspaceId), "options"],
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/automations/options", ws(workspaceId))),
  });
}

export function useSaveAutomation(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: AutomationBody }) =>
      id
        ? call(api.client.PUT("/v1/workspaces/{workspace_id}/automations/{automation_id}", { ...one(workspaceId, id), body }))
        : call(api.client.POST("/v1/workspaces/{workspace_id}/automations", { ...ws(workspaceId), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: automationKeys.all(workspaceId) }),
  });
}

export function useAutomationAction(workspaceId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: automationKeys.all(workspaceId) });
  return {
    toggle: useMutation({
      mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
        call(api.client.PATCH("/v1/workspaces/{workspace_id}/automations/{automation_id}", { ...one(workspaceId, id), body: { enabled } })),
      onSuccess: refresh,
    }),
    run: useMutation({
      mutationFn: (id: string) => call(api.client.POST("/v1/workspaces/{workspace_id}/automations/{automation_id}/run", one(workspaceId, id))),
      onSuccess: refresh,
    }),
    rotate: useMutation({
      mutationFn: (id: string) => call(api.client.POST("/v1/workspaces/{workspace_id}/automations/{automation_id}/rotate-token", one(workspaceId, id))),
    }),
    remove: useMutation({
      mutationFn: (id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/automations/{automation_id}", one(workspaceId, id))),
      onSuccess: refresh,
    }),
  };
}

export function useAutomationRuns(workspaceId: string, automationId: string, enabled: boolean) {
  return useQuery({
    queryKey: automationKeys.runs(workspaceId, automationId),
    enabled,
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/automations/{automation_id}/runs", one(workspaceId, automationId))),
    // keep looking while something is waiting or working
    refetchInterval: (query) => (query.state.data?.some((r) => r.status === "queued" || r.status === "running") ? 3000 : false),
  });
}

// ---- connectors ----------------------------------------------------------------------------------

export function useAllSources(workspaceId: string) {
  return useQuery({
    queryKey: automationKeys.sources(workspaceId),
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/sources", ws(workspaceId))),
    refetchInterval: (query) => (query.state.data?.some((s) => s.status === "running") ? 3000 : false),
  });
}

export function useSourceAction(workspaceId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId] });
  const at = (collection_id: string, source_id: string) => ({ params: { path: { workspace_id: workspaceId, collection_id, source_id } } });
  return {
    add: useMutation({
      mutationFn: ({ collectionId, body }: { collectionId: string; body: SourceCreate }) =>
        call(api.client.POST("/v1/workspaces/{workspace_id}/collections/{collection_id}/sources", { params: { path: { workspace_id: workspaceId, collection_id: collectionId } }, body })),
      onSuccess: refresh,
    }),
    sync: useMutation({
      mutationFn: ({ collectionId, sourceId }: { collectionId: string; sourceId: string }) =>
        call(api.client.POST("/v1/workspaces/{workspace_id}/collections/{collection_id}/sources/{source_id}/sync", at(collectionId, sourceId))),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: ({ collectionId, sourceId }: { collectionId: string; sourceId: string }) =>
        call(api.client.DELETE("/v1/workspaces/{workspace_id}/collections/{collection_id}/sources/{source_id}", at(collectionId, sourceId))),
      onSuccess: refresh,
    }),
  };
}
