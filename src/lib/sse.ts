/**
 * Server-sent events over fetch. The browser's EventSource cannot send an Authorization header
 * or a POST body, and the engine needs both (answers are POSTs, every route needs a token), so
 * events are read from a fetch response stream and parsed here.
 */
import { ApiError, fromResponse, networkError } from "./api/errors";

export type ServerEvent = {
  /** The event name; "message" when the server sent none. */
  event: string;
  /** The raw data lines joined with newlines. */
  data: string;
  id?: string;
};

/** Incremental parser: feed it text as it arrives, get back the events that are complete. */
export class SSEParser {
  private buffer = "";
  private event = "";
  private data: string[] = [];
  private id: string | undefined;

  feed(chunk: string): ServerEvent[] {
    this.buffer += chunk;
    const events: ServerEvent[] = [];
    let newline: number;
    while ((newline = this.buffer.search(/\r\n|\n|\r/)) >= 0) {
      const lineEnd = this.buffer.slice(newline).match(/^(\r\n|\n|\r)/)![0].length;
      // A lone "\r" at the very end may be the first half of "\r\n": wait for more.
      if (this.buffer[newline] === "\r" && newline + 1 === this.buffer.length) break;
      const line = this.buffer.slice(0, newline);
      this.buffer = this.buffer.slice(newline + lineEnd);
      const done = this.line(line);
      if (done) events.push(done);
    }
    return events;
  }

  private line(line: string): ServerEvent | null {
    if (line === "") {
      if (this.data.length === 0 && !this.event) return null;
      const out: ServerEvent = { event: this.event || "message", data: this.data.join("\n"), id: this.id };
      this.event = "";
      this.data = [];
      return out;
    }
    if (line.startsWith(":")) return null; // a comment, used by the engine as a keep-alive
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") this.event = value;
    else if (field === "data") this.data.push(value);
    else if (field === "id") this.id = value;
    return null;
  }
}

/** Parse a whole text body at once (for tests and for finished runs). */
export function parseSSE(text: string): ServerEvent[] {
  return new SSEParser().feed(text + "\n\n"); // an unterminated last event still counts
}

export function json<T = unknown>(event: ServerEvent): T {
  return JSON.parse(event.data) as T;
}

export type StreamInit = {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  signal?: AbortSignal;
  fetch?: typeof fetch;
};

/** Open a stream and yield its events as they arrive. Throws ApiError if the request fails. */
export async function* streamEvents(url: string, init: StreamInit = {}): AsyncGenerator<ServerEvent> {
  const doFetch = init.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(url, {
      method: init.method ?? "GET",
      headers: {
        Accept: "text/event-stream",
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });
  } catch (error) {
    if (init.signal?.aborted) return;
    throw error instanceof ApiError ? error : networkError(new URL(url).origin);
  }
  if (!response.ok) {
    // Read the text once, then try it as JSON: a body can only be read a single time.
    const text = await response.text().catch(() => "");
    let body: unknown = text;
    try {
      body = JSON.parse(text);
    } catch {
      /* not JSON: keep the text */
    }
    throw fromResponse(response.status, body, response.headers.get("x-request-id"));
  }
  if (!response.body) throw new ApiError(0, "The server sent no stream", { title: "Network error" });
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parser = new SSEParser();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const event of parser.feed(value)) yield event;
    }
    for (const event of parser.feed("\n\n")) yield event; // a final event the server did not terminate
  } catch (error) {
    if (init.signal?.aborted) return;
    throw error instanceof ApiError ? error : networkError(new URL(url).origin);
  } finally {
    reader.cancel().catch(() => {});
  }
}
