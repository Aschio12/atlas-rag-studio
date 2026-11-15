"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api/errors";
import { streamEvents, type ServerEvent, type StreamInit } from "./sse";

export type StreamStatus = "idle" | "connecting" | "open" | "closed" | "error";

type Options = Omit<StreamInit, "signal"> & {
  /** Start streaming only while this is true (default true). */
  enabled?: boolean;
  onEvent: (event: ServerEvent) => void;
  onClose?: () => void;
};

/**
 * Follow a server-sent event stream for as long as the component is mounted and `enabled`.
 * Aborts on unmount or when `url` changes; `restart()` opens it again. Handlers may change
 * between renders without restarting the stream.
 */
export function useEventStream(url: string | null, options: Options) {
  const { enabled = true, onEvent, onClose, ...init } = options;
  const [status, setStatus] = useState<StreamStatus>("idle");
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const handlers = useRef({ onEvent, onClose });
  const initRef = useRef(init);
  useEffect(() => {
    handlers.current = { onEvent, onClose };
    initRef.current = init;
  });

  useEffect(() => {
    if (!url || !enabled) return;
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      setStatus("connecting");
      setError(null);
      try {
        for await (const event of streamEvents(url, { ...initRef.current, signal: controller.signal })) {
          if (cancelled) return;
          setStatus("open");
          handlers.current.onEvent(event);
        }
        if (!cancelled) {
          setStatus("closed");
          handlers.current.onClose?.();
        }
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof ApiError ? e : new ApiError(0, "The stream was interrupted"));
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url, enabled, attempt]);

  const restart = useCallback(() => setAttempt((n) => n + 1), []);
  return { status, error, restart };
}
