"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { testRequest, type AgentDraft } from "./agent-draft";
import { describe } from "./api/errors";
import { authHeaders, streamUrl } from "./api/stream";
import { applyEvent, failTurn, newTurn, stopTurn, type Turn } from "./chat-stream";
import { json, streamEvents } from "./sse";

export type TestTurn = { id: number; turn: Turn };

/**
 * Trying an agent that may not be saved yet (Phase 9.1): each question goes to the stateless
 * answer endpoint with the form's settings and the earlier turns as history. Nothing is stored.
 */
export function useTestChat(workspaceId: string, hasReranker: boolean) {
  const [turns, setTurns] = useState<TestTurn[]>([]);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<TestTurn[]>([]);
  const counter = useRef(0);
  const commit = useCallback((next: TestTurn[]) => {
    list.current = next;
    setTurns(next);
  }, []);
  const change = useCallback((id: number, fn: (t: Turn) => Turn) => commit(list.current.map((x) => (x.id === id ? { id, turn: fn(x.turn) } : x))), [commit]);

  useEffect(() => () => abort.current?.abort(), []);

  const send = useCallback(
    async (draft: AgentDraft, question: string) => {
      if (!question.trim() || abort.current) return;
      const controller = new AbortController();
      abort.current = controller;
      const history = list.current
        .filter((t) => t.turn.status === "done")
        .flatMap((t) => [
          { role: "user" as const, content: t.turn.question },
          { role: "assistant" as const, content: t.turn.text.slice(0, 4000) },
        ]);
      const id = counter.current++;
      commit([...list.current, { id, turn: newTurn(question.trim()) }]);
      try {
        const events = streamEvents(streamUrl(`/v1/workspaces/${workspaceId}/answer`), {
          method: "POST",
          headers: authHeaders(),
          body: testRequest(draft, question.trim(), history, hasReranker),
          signal: controller.signal,
        });
        for await (const event of events) {
          if (controller.signal.aborted) return;
          change(id, (t) => applyEvent(t, event.event, json<Record<string, unknown>>(event)));
        }
        if (!controller.signal.aborted) change(id, (t) => failTurn(t, "The connection closed before the answer was finished."));
      } catch (error) {
        if (!controller.signal.aborted) change(id, (t) => failTurn(t, describe(error).message));
      } finally {
        if (abort.current === controller) abort.current = null;
      }
    },
    [change, commit, hasReranker, workspaceId],
  );

  const stop = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    commit(list.current.map((x) => ({ id: x.id, turn: stopTurn(x.turn) })));
  }, [commit]);

  const clear = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    commit([]);
  }, [commit]);

  const last = turns.at(-1)?.turn.status;
  return { turns, busy: last === "waiting" || last === "streaming", send, stop, clear };
}
