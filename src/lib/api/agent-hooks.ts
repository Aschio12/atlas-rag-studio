/** Saved agents, templates, teams and memory (Phase 9). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "./index";
import type { AgentBody } from "./types";

const call = <T>(promise: Promise<{ data?: T; error?: unknown; response: Response }>) => unwrap<T>(promise, api.baseUrl);
const ws = (workspace_id: string) => ({ params: { path: { workspace_id } } });

export const agentKeys = {
  agents: (w: string) => ["workspaces", w, "agents"] as const,
  options: (w: string) => ["workspaces", w, "agent-options"] as const,
  templates: (w: string) => ["workspaces", w, "agent-templates"] as const,
  team: (w: string, id: string) => ["workspaces", w, "team", id] as const,
  memory: (w: string) => ["workspaces", w, "memory"] as const,
};

export function useAgents(workspaceId: string) {
  return useQuery({ queryKey: agentKeys.agents(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/agents", ws(workspaceId))) });
}

export function useAgent(workspaceId: string, agentId: string | null) {
  return useQuery({
    queryKey: [...agentKeys.agents(workspaceId), agentId],
    enabled: !!agentId,
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/agents/{agent_id}", { params: { path: { workspace_id: workspaceId, agent_id: agentId! } } })),
  });
}

export function useAgentOptions(workspaceId: string) {
  return useQuery({ queryKey: agentKeys.options(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/agent-options", ws(workspaceId))) });
}

export function useSaveAgent(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string | null; body: AgentBody }) =>
      id
        ? call(api.client.PUT("/v1/workspaces/{workspace_id}/agents/{agent_id}", { params: { path: { workspace_id: workspaceId, agent_id: id } }, body }))
        : call(api.client.POST("/v1/workspaces/{workspace_id}/agents", { ...ws(workspaceId), body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: agentKeys.agents(workspaceId) }),
  });
}

export function useDeleteAgent(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/agents/{agent_id}", { params: { path: { workspace_id: workspaceId, agent_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: agentKeys.agents(workspaceId) }),
  });
}

export function useAgentTemplates(workspaceId: string) {
  return useQuery({ queryKey: agentKeys.templates(workspaceId), staleTime: Infinity, queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/agent-templates", ws(workspaceId))) });
}

export function useCloneTemplate(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => call(api.client.POST("/v1/workspaces/{workspace_id}/agent-templates/{key}/clone", { params: { path: { workspace_id: workspaceId, key } } })),
    // a clone adds an agent, a project and documents being processed
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId] }),
  });
}

// ---- teams ---------------------------------------------------------------------------------------

export function useTeam(workspaceId: string, teamId: string | null) {
  return useQuery({
    queryKey: agentKeys.team(workspaceId, teamId ?? "none"),
    enabled: !!teamId,
    queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/teams/{team_id}", { params: { path: { workspace_id: workspaceId, team_id: teamId! } } })),
  });
}

export function useSaveTeam(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, yaml }: { id: string | null; yaml: string }) =>
      id
        ? call(api.client.PUT("/v1/workspaces/{workspace_id}/teams/{team_id}", { params: { path: { workspace_id: workspaceId, team_id: id } }, body: { yaml } }))
        : call(api.client.POST("/v1/workspaces/{workspace_id}/teams", { ...ws(workspaceId), body: { yaml } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId] }),
  });
}

export function useRunTeam(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ teamId, task }: { teamId: string; task: string }) =>
      call(api.client.POST("/v1/workspaces/{workspace_id}/teams/{team_id}/run", { params: { path: { workspace_id: workspaceId, team_id: teamId } }, body: { task } as never })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workspaces", workspaceId, "runs"] }),
  });
}

// ---- memory --------------------------------------------------------------------------------------

export function useMemory(workspaceId: string) {
  return useQuery({ queryKey: agentKeys.memory(workspaceId), queryFn: () => call(api.client.GET("/v1/workspaces/{workspace_id}/memory", ws(workspaceId))) });
}

export function useAddFact(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => call(api.client.POST("/v1/workspaces/{workspace_id}/memory", { ...ws(workspaceId), body: { text } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: agentKeys.memory(workspaceId) }),
  });
}

export function useUpdateFact(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; text?: string; enabled?: boolean }) =>
      call(api.client.PATCH("/v1/workspaces/{workspace_id}/memory/{fact_id}", { params: { path: { workspace_id: workspaceId, fact_id: id } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: agentKeys.memory(workspaceId) }),
  });
}

export function useDeleteFact(workspaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(api.client.DELETE("/v1/workspaces/{workspace_id}/memory/{fact_id}", { params: { path: { workspace_id: workspaceId, fact_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: agentKeys.memory(workspaceId) }),
  });
}
