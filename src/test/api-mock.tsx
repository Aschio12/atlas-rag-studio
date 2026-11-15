import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import { vi } from "vitest";

export type Call = { method: string; path: string; query: URLSearchParams; body: unknown; headers: Headers };
export type Handler = (call: Call, params: Record<string, string>) => Response | Promise<Response> | unknown;

export const json = (data: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

export const problem = (status: number, detail: string, extra: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ status, detail, title: detail, request_id: "req-test", ...extra }), {
    status,
    headers: { "content-type": "application/problem+json", "x-request-id": "req-test" },
  });

function matcher(pattern: string) {
  const [method, path] = pattern.split(" ") as [string, string];
  const names: string[] = [];
  const re = new RegExp(
    "^" + path.replace(/:([a-z_]+)/g, (_, name: string) => (names.push(name), "([^/]+)")) + "$",
  );
  return { method, re, names };
}

/**
 * Replace `fetch` with a router: `{"GET /v1/workspaces/:ws/jobs": () => json({...})}`. A handler may
 * return a Response or plain data (sent as 200 JSON). An unrouted request fails the test loudly.
 */
export function mockApi(routes: Record<string, Handler>) {
  const compiled = Object.entries(routes).map(([pattern, handler]) => ({ ...matcher(pattern), handler }));
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (input: Request | string | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    let body: unknown = undefined;
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("application/json")) body = await request.clone().json().catch(() => undefined);
    else if (type.includes("multipart/form-data")) body = await request.clone().formData().catch(() => undefined);
    const call: Call = { method: request.method, path: url.pathname, query: url.searchParams, body, headers: request.headers };
    calls.push(call);
    for (const route of compiled) {
      if (route.method !== request.method) continue;
      const match = route.re.exec(url.pathname);
      if (!match) continue;
      const params = Object.fromEntries(route.names.map((name, i) => [name, match[i + 1]!]));
      const result = await route.handler(call, params);
      return result instanceof Response ? result : json(result);
    }
    throw new Error(`Unrouted request in a test: ${request.method} ${url.pathname}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return {
    calls,
    fetchMock,
    called: (method: string, path: string | RegExp) =>
      calls.filter((c) => c.method === method && (typeof path === "string" ? c.path === path : path.test(c.path))),
  };
}

export function newQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
}

/** Render inside a fresh QueryClient (no retries, so a failure shows up at once). */
export function renderWithQuery(ui: React.ReactElement, options?: RenderOptions & { client?: QueryClient }) {
  const client = options?.client ?? newQueryClient();
  const result = render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>, options);
  return { ...result, client };
}

export function queryWrapper(client = newQueryClient()) {
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { Wrapper, client };
}

export const WS = "11111111-1111-4111-8111-111111111111";
export const iso = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString().replace("Z", "");

export const workspace = (over: Record<string, unknown> = {}) => ({
  id: WS, name: "Acme Support", slug: "acme-support", plan: "pro", role: "owner", created_at: iso(-86_400_000), ...over,
});
export const user = (over: Record<string, unknown> = {}) => ({
  id: "22222222-2222-4222-8222-222222222222", email: "ada@example.com", display_name: "Ada Lovelace", created_at: iso(-1e9), ...over,
});
export const collection = (over: Record<string, unknown> = {}) => ({
  id: "33333333-3333-4333-8333-333333333333", workspace_id: WS, name: "Handbook", description: "Policies and onboarding",
  chunking_strategy: "recursive", chunking_config: {}, enrichment: {}, graph: { enabled: false }, graph_state: {},
  embed_model: "fake-embed", document_count: 3, created_at: iso(-3_600_000), updated_at: iso(-3_600_000), ...over,
});
export const doc = (over: Record<string, unknown> = {}) => ({
  id: "44444444-4444-4444-8444-444444444444", collection_id: "33333333-3333-4333-8333-333333333333", title: "refunds.md",
  source_type: "upload", source_uri: null, filename: "refunds.md", kind: "markdown", size_bytes: 2048, content_hash: "x",
  status: "ready", metadata: {}, attributes: {}, job: null, created_at: iso(-60_000), updated_at: iso(-60_000), ...over,
});
export const job = (over: Record<string, unknown> = {}) => ({
  id: "55555555-5555-4555-8555-555555555555", document_id: "44444444-4444-4444-8444-444444444444", document_title: "refunds.md",
  state: "done", progress: 100, attempts: 1, error: null, created_at: iso(-120_000), started_at: iso(-110_000), finished_at: iso(-100_000), ...over,
});
export const run = (over: Record<string, unknown> = {}) => ({
  id: "66666666-6666-4666-8666-666666666666", kind: "agent", question: "Compare refunds and shipping", status: "done", progress: 100,
  route: "comparison", error: null, usage: {}, created_at: iso(-300_000), started_at: iso(-299_000), finished_at: iso(-290_000), ...over,
});
