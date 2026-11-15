import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEventStream } from "./use-event-stream";

function sse(...chunks: string[]) {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const chunk of chunks) c.enqueue(enc.encode(chunk));
      c.close();
    },
  });
}

describe("useEventStream", () => {
  it("delivers events in order and ends as closed", async () => {
    const fetchMock = vi.fn(async () => new Response(sse("event: a\ndata: 1\n\nevent: b\ndata: 2\n\n")));
    const seen: string[] = [];
    const onClose = vi.fn();
    const { result } = renderHook(() =>
      useEventStream("http://api/run", {
        fetch: fetchMock as unknown as typeof fetch,
        onEvent: (e) => seen.push(`${e.event}:${e.data}`),
        onClose,
      }),
    );
    await waitFor(() => expect(result.current.status).toBe("closed"));
    expect(seen).toEqual(["a:1", "b:2"]);
    expect(onClose).toHaveBeenCalledOnce();
    expect(result.current.error).toBeNull();
  });

  it("does nothing without a url or while disabled", async () => {
    const fetchMock = vi.fn();
    const { result, rerender } = renderHook(
      ({ url, enabled }: { url: string | null; enabled: boolean }) =>
        useEventStream(url, { enabled, fetch: fetchMock as unknown as typeof fetch, onEvent: () => {} }),
      { initialProps: { url: null as string | null, enabled: true } },
    );
    expect(result.current.status).toBe("idle");
    rerender({ url: "http://api/x", enabled: false });
    expect(result.current.status).toBe("idle");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports a failed request and can be restarted", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      return calls === 1
        ? new Response(JSON.stringify({ detail: "Run not found" }), { status: 404 })
        : new Response(sse("event: ok\ndata: 1\n\n"));
    });
    const seen: string[] = [];
    const { result } = renderHook(() =>
      useEventStream("http://api/run", { fetch: fetchMock as unknown as typeof fetch, onEvent: (e) => seen.push(e.event) }),
    );
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.error?.status).toBe(404);
    act(() => result.current.restart());
    await waitFor(() => expect(result.current.status).toBe("closed"));
    expect(seen).toEqual(["ok"]);
    expect(result.current.error).toBeNull();
  });

  it("aborts the request when it unmounts", async () => {
    let signal: AbortSignal | undefined;
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      signal = init.signal as AbortSignal;
      return new Promise<Response>(() => {});
    });
    const { unmount } = renderHook(() =>
      useEventStream("http://api/run", { fetch: fetchMock as unknown as typeof fetch, onEvent: () => {} }),
    );
    await waitFor(() => expect(signal).toBeDefined());
    unmount();
    expect(signal!.aborted).toBe(true);
  });

  it("uses the latest handler without reconnecting", async () => {
    const fetchMock = vi.fn(async () => new Response(sse("event: a\ndata: 1\n\n")));
    const calls: string[] = [];
    const { rerender } = renderHook(
      ({ tag }: { tag: string }) =>
        useEventStream("http://api/run", {
          fetch: fetchMock as unknown as typeof fetch,
          onEvent: () => calls.push(tag),
        }),
      { initialProps: { tag: "first" } },
    );
    rerender({ tag: "second" });
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
