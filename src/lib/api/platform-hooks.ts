/** Usage, the dead-letter queue, API keys and widget sites (Phase 10). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./index";
import type { WidgetSiteBody } from "./types";

const call = <T>(promise: Promise<{ data?: T; error?: unknown; response: Response }>) => unwrap<T>(promise, api.baseUrl);
const ws = (workspace_id: string) => ({ params: { path: { workspace_id } } });

export const platformKeys = {
  usage: (w: string) => ["workspaces", w, "usage"] as const,
  dead: (w: string) => ["workspaces", w, "dead-letter"] as const,
  apiKeys: (w: string) => ["workspaces", w, "api-keys"] as const,
  sites: (w: string) => ["workspaces", w, "widget-sites"] as const,
};

export function useUsage(workspaceId: string) {
  return useQuery({ queryKey: platformKeys.usage(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/usage", ws(workspaceId))) });
}

export function useDeadLetter(workspaceId: string) {
  return useQuery({ queryKey: platformKeys.dead(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/dead-letter", ws(workspaceId))) });
}

export function useDeadLetterActions(workspaceId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId] });
  return {
    retryAll: useMutation({ mutationFn: () => call(api.client.POST("/v1/workspaces/{workspace_id}/dead-letter/retry", ws(workspaceId))), onSuccess: refresh }),
    discard: useMutation({
      mutationFn: (job_id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/dead-letter/{job_id}", { params: { path: { workspace_id: workspaceId, job_id } } })),
      onSuccess: refresh,
    }),
  };
}

export function useApiKeys(workspaceId: string, enabled: boolean) {
  return useQuery({ queryKey: platformKeys.apiKeys(workspaceId), enabled, queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/api-keys", ws(workspaceId))) });
}

export function useApiKeyActions(workspaceId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: platformKeys.apiKeys(workspaceId) });
  return {
    create: useMutation({ mutationFn: (name: string) => call(api.client.POST("/v1/workspaces/{workspace_id}/api-keys", { ...ws(workspaceId), body: { name } })), onSuccess: refresh }),
    revoke: useMutation({
      mutationFn: (key_id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/api-keys/{key_id}", { params: { path: { workspace_id: workspaceId, key_id } } })),
      onSuccess: refresh,
    }),
  };
}

export function useWidgetSites(workspaceId: string) {
  return useQuery({ queryKey: platformKeys.sites(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/widget-sites", ws(workspaceId))) });
}

export function useWidgetSiteActions(workspaceId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: platformKeys.sites(workspaceId) });
  const one = (site_id: string) => ({ params: { path: { workspace_id: workspaceId, site_id } } });
  return {
    save: useMutation({
      mutationFn: ({ id, body }: { id: string | null; body: WidgetSiteBody }) =>
        id
          ? call(api.client.PUT("/v1/workspaces/{workspace_id}/widget-sites/{site_id}", { ...one(id), body }))
          : call(api.client.POST("/v1/workspaces/{workspace_id}/widget-sites", { ...ws(workspaceId), body })),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/widget-sites/{site_id}", one(id))), onSuccess: refresh }),
  };
}
