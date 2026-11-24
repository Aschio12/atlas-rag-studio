"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, describe } from "./api/errors";
import { api } from "./api";
import { authHeaders, streamUrl } from "./api/stream";
import { applyEvent, failTurn, newTurn, stopTurn, type Done, type Turn } from "./chat-stream";
import { json, streamEvents } from "./sse";

export type SendOptions = {
  collectionIds?: string[];
  strategy?: "simple" | "auto" | "agent";
  /** Extra retrieval settings (the inspector's toggles). */
  retrieval?: Record<string, unknown>;
};

/**
 * One chat. `turn` is the answer being written right now (null when idle); once it is done the
 * conversation query is refetched and the saved message takes its place in the list.
 */
export function useChat(workspaceId: string, conversationId: string | null, onConversation: (id: string) => void) {
  const qc = useQueryClient();
  const [turn, setTurn] = useState<Turn | null>(null);
  const abort = useRef<AbortController | null>(null);
  const turnRef = useRef<Turn | null>(null);
  const update = useCallback((next: Turn | null) => {
    turnRef.current = next;
    setTurn(next);
  }, []);

  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(
    async (content: string, options: SendOptions = {}) => {
      const question = content.trim();
      if (!question || abort.current) return;
      const controller = new AbortController();
      abort.current = controller;
      update(newTurn(question));
      try {
        let id = conversationId;
        if (!id) {
          const created = await api.client.POST("/v1/workspaces/{workspace_id}/conversations", {
            params: { path: { workspace_id: workspaceId } },
            body: {},
            signal: controller.signal,
          });
          if (created.error || !created.data) throw new ApiError(created.response.status, "Could not start the conversation");
          id = created.data.id;
          onConversation(id);
        }
        const body = {
          content: question,
          stream: true,
          strategy: options.strategy ?? "auto",
          ...(options.collectionIds?.length ? { collection_ids: options.collectionIds } : {}),
          ...(options.retrieval ? { retrieval: options.retrieval } : {}),
        };
        const url = streamUrl(`/v1/workspaces/${workspaceId}/conversations/${id}/messages`);
        for await (const event of streamEvents(url, { method: "POST", headers: authHeaders(), body, signal: controller.signal })) {
          if (controller.signal.aborted) break; // stopped or reset: late events are not wanted
          const data = json<Record<string, unknown>>(event);
          update(applyEvent(turnRef.current ?? newTurn(question), event.event, data));
          if (event.event === "done") {
            const done = data as unknown as Done;
            await qc.invalidateQueries({ queryKey: ["workspaces", workspaceId, "conversations"] });
            if (done.conversation_id) update(null); // the saved copy is in the list now
          }
        }
        // when stopped or reset, stop() and reset() have already settled the turn; a newer turn may
        // be on screen by now, so leave it alone
        if (controller.signal.aborted) return;
        if (turnRef.current && (turnRef.current.status === "waiting" || turnRef.current.status === "streaming")) {
          update(failTurn(turnRef.current, "The connection closed before the answer was finished."));
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const { message } = describe(error);
        if (turnRef.current) update(failTurn(turnRef.current, message, error instanceof ApiError && error.status ? String(error.status) : undefined));
      } finally {
        if (abort.current === controller) abort.current = null;
      }
    },
    [conversationId, onConversation, qc, update, workspaceId],
  );

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null; // a new question may be asked at once, whether or not the old stream has wound down
    if (turnRef.current) update(stopTurn(turnRef.current));
  }, [update]);

  const reset = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    update(null);
  }, [update]);

  return { turn, busy: turn?.status === "waiting" || turn?.status === "streaming", send, stop, reset };
}
