import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./api/errors";
import { json, parseSSE, SSEParser, streamEvents } from "./sse";

describe("SSEParser", () => {
  it("parses named events with data", () => {
    expect(parseSSE('event: token\ndata: {"text":"Hi"}\n\nevent: done\ndata: {}\n\n')).toEqual([
      { event: "token", data: '{"text":"Hi"}', id: undefined },
      { event: "done", data: "{}", id: undefined },
    ]);
  });

  it("defaults the name to message and joins multi-line data", () => {
    expect(parseSSE("data: one\ndata: two\n\n")).toEqual([{ event: "message", data: "one\ntwo", id: undefined }]);
  });

  it("ignores comments (the engine's keep-alives) and unknown fields", () => {
    const events = parseSSE(": stream open\n\n: ping\n\nretry: 5000\nevent: a\ndata: 1\n\n");
    expect(events).toEqual([{ event: "a", data: "1", id: undefined }]);
  });

  it("handles the colon, space and no-space forms and an empty value", () => {
    expect(parseSSE("event:a\ndata:b\n\n")[0]).toMatchObject({ event: "a", data: "b" });
    expect(parseSSE("event: a\ndata\n\n")[0]).toMatchObject({ event: "a", data: "" });
    expect(parseSSE("data:  two spaces\n\n")[0]!.data).toBe(" two spaces");
  });

  it("reads CRLF and CR line endings", () => {
    expect(parseSSE("event: a\r\ndata: 1\r\n\r\n")).toHaveLength(1);
    expect(parseSSE("event: a\rdata: 1\r\r")).toHaveLength(1);
  });

  it("keeps the id", () => {
    expect(parseSSE("id: 7\nevent: a\ndata: x\n\n")[0]!.id).toBe("7");
  });

  it("gives the same events however the text is cut into chunks", () => {
    const text = 'event: token\ndata: {"text":"héllo"}\n\n: ping\n\nevent: done\r\ndata: {"ok":true}\r\n\r\n';
    const whole = parseSSE(text);
    for (const size of [1, 2, 3, 5, 7, 11]) {
      const parser = new SSEParser();
      const events = [];
      for (let i = 0; i < text.length; i += size) events.push(...parser.feed(text.slice(i, i + size)));
      expect(events, `chunks of ${size}`).toEqual(whole);
    }
  });

  it("does not emit an event until its blank line arrives", () => {
    const parser = new SSEParser();
    expect(parser.feed("event: a\ndata: 1\n")).toEqual([]);
    expect(parser.feed("\n")).toHaveLength(1);
  });

  it("flushes an event the server never terminated", () => {
    expect(parseSSE("event: done\ndata: {}")).toHaveLength(1);
  });

  it("decodes JSON data", () => {
    expect(json<{ n: number }>({ event: "x", data: '{"n":3}' })).toEqual({ n: 3 });
  });
});

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(enc.encode(c));
      controller.close();
    },
  });
}

function respond(body: BodyInit | null, init: ResponseInit = {}) {
  return (async () => new Response(body, { status: 200, ...init })) as unknown as typeof fetch;
}

async function collect(gen: AsyncGenerator<unknown>) {
  const out: unknown[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

describe("streamEvents", () => {
  it("yields events as they arrive, across chunk boundaries and multi-byte characters", async () => {
    const fetchMock = respond(streamOf(['event: token\ndata: {"t":"he', 'llo wörld"}\n\nevent: done\n', "data: {}\n\n"]));
    const events = await collect(streamEvents("http://api/x", { fetch: fetchMock }));
    expect(events).toEqual([
      { event: "token", data: '{"t":"hello wörld"}', id: undefined },
      { event: "done", data: "{}", id: undefined },
    ]);
  });

  it("sends the headers and a JSON body", async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fetchMock = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(streamOf([]), { status: 200 });
    }) as unknown as typeof fetch;
    await collect(
      streamEvents("http://api/answer", {
        method: "POST",
        headers: { Authorization: "Bearer t" },
        body: { question: "hi", stream: true },
        fetch: fetchMock,
      }),
    );
    const headers = seen!.init.headers as Record<string, string>;
    expect(seen!.init.method).toBe("POST");
    expect(headers).toMatchObject({ Accept: "text/event-stream", Authorization: "Bearer t", "Content-Type": "application/json" });
    expect(seen!.init.body).toBe('{"question":"hi","stream":true}');
  });

  it("turns a failed response into an ApiError with the problem's words", async () => {
    const fetchMock = respond(JSON.stringify({ detail: "Run not found", request_id: "r9" }), {
      status: 404,
      headers: { "content-type": "application/problem+json" },
    });
    await expect(collect(streamEvents("http://api/x", { fetch: fetchMock }))).rejects.toMatchObject({
      status: 404,
      message: "Run not found",
      requestId: "r9",
    });
  });

  it("copes with an error body that is not JSON", async () => {
    const fetchMock = respond("upstream exploded", { status: 502 });
    await expect(collect(streamEvents("http://api/x", { fetch: fetchMock }))).rejects.toMatchObject({
      status: 502,
      message: "upstream exploded",
    });
  });

  it("reports an unreachable server as a network error", async () => {
    const fetchMock = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    const error = await collect(streamEvents("http://localhost:8000/x", { fetch: fetchMock })).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.isNetwork).toBe(true);
    expect(error.message).toContain("http://localhost:8000");
  });

  it("ends quietly when the caller aborts", async () => {
    const controller = new AbortController();
    const fetchMock = (async (_url: string, init: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init.signal!.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      });
    }) as unknown as typeof fetch;
    const pending = collect(streamEvents("http://api/x", { fetch: fetchMock, signal: controller.signal }));
    controller.abort();
    await expect(pending).resolves.toEqual([]);
  });

  it("stops reading when the consumer stops", async () => {
    let cancelled = false;
    const enc = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(enc.encode("event: tick\ndata: 1\n\n"));
      },
      cancel() {
        cancelled = true;
      },
    });
    const events = streamEvents("http://api/x", { fetch: respond(body) });
    await events.next(); // read one event, then stop listening
    await events.return(undefined);
    await vi.waitFor(() => expect(cancelled).toBe(true)); // the cancel travels through the decoder
  });
});
