import { describe, expect, it, vi } from "vitest";
import { createApi, unwrap } from "./client";
import { ApiError } from "./errors";

function setup(handler: (request: Request) => Response | Promise<Response>, token: string | null = "tok") {
  const onUnauthorized = vi.fn();
  const seen: Request[] = [];
  const api = createApi({
    baseUrl: "http://engine.test",
    getToken: () => token,
    onUnauthorized,
    fetch: (async (input: Request) => {
      seen.push(input);
      return handler(input);
    }) as unknown as typeof fetch,
  });
  return { api, onUnauthorized, seen };
}

const ok = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

describe("createApi", () => {
  it("sends the bearer token and calls the engine's address", async () => {
    const { api, seen } = setup(() => ok({ items: [], total: 0 }));
    await api.client.GET("/v1/workspaces");
    expect(seen[0]!.url).toBe("http://engine.test/v1/workspaces");
    expect(seen[0]!.headers.get("Authorization")).toBe("Bearer tok");
  });

  it("sends no Authorization header when signed out", async () => {
    const { api, seen } = setup(() => ok({ items: [], total: 0 }), null);
    await api.client.GET("/v1/workspaces");
    expect(seen[0]!.headers.has("Authorization")).toBe(false);
  });

  it("reports a rejected token, but not a failed login", async () => {
    const rejected = () => new Response(JSON.stringify({ detail: "no" }), { status: 401, headers: { "content-type": "application/problem+json" } });
    const { api, onUnauthorized } = setup(rejected);
    await api.client.GET("/v1/auth/me");
    expect(onUnauthorized).toHaveBeenCalledOnce();
    await api.client.POST("/v1/auth/login", { body: { email: "a@b.co", password: "x" } });
    expect(onUnauthorized).toHaveBeenCalledOnce(); // a wrong password is not an expired session
  });

  it("sends JSON bodies and path parameters", async () => {
    const { api, seen } = setup(() => ok({ id: "w1" }, 201));
    await api.client.PATCH("/v1/workspaces/{workspace_id}", { params: { path: { workspace_id: "abc" } }, body: { name: "New" } });
    expect(seen[0]!.method).toBe("PATCH");
    expect(new URL(seen[0]!.url).pathname).toBe("/v1/workspaces/abc");
    expect(await seen[0]!.clone().json()).toEqual({ name: "New" });
  });
});

describe("unwrap", () => {
  it("returns the data of a successful call", async () => {
    const { api } = setup(() => ok({ items: [1], total: 1 }));
    expect(await unwrap(api.client.GET("/v1/workspaces"), api.baseUrl)).toEqual({ items: [1], total: 1 });
  });

  it("throws the engine's explanation for a failed call", async () => {
    const { api } = setup(
      () => new Response(JSON.stringify({ detail: "Workspace not found", request_id: "r1" }), { status: 404, headers: { "content-type": "application/problem+json", "x-request-id": "r1" } }),
    );
    const error = await unwrap(api.client.GET("/v1/workspaces/{workspace_id}", { params: { path: { workspace_id: "x" } } }), api.baseUrl).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: "Workspace not found", requestId: "r1" });
  });

  it("collects validation errors by field", async () => {
    const { api } = setup(
      () => new Response(JSON.stringify({ detail: "invalid", errors: [{ loc: ["body", "email"], msg: "must be a valid email address", type: "x" }] }), { status: 422, headers: { "content-type": "application/problem+json" } }),
    );
    const error = await unwrap(api.client.POST("/v1/auth/login", { body: { email: "x", password: "y" } }), api.baseUrl).catch((e) => e);
    expect(error.fieldErrors).toEqual({ email: "must be a valid email address" });
  });

  it("says where it tried when the server cannot be reached", async () => {
    const { api } = setup(() => {
      throw new TypeError("Failed to fetch");
    });
    const error = await unwrap(api.client.GET("/v1/workspaces"), api.baseUrl).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.isNetwork).toBe(true);
    expect(error.message).toContain("http://engine.test");
  });

  it("copes with a 204 that has no body", async () => {
    const { api } = setup(() => new Response(null, { status: 204 }));
    await expect(
      unwrap(api.client.DELETE("/v1/workspaces/{workspace_id}", { params: { path: { workspace_id: "x" } } }), api.baseUrl),
    ).resolves.toBeUndefined();
  });

  it("copes with an error body that is plain text", async () => {
    const { api } = setup(() => new Response("Bad gateway", { status: 502 }));
    const error = await unwrap(api.client.GET("/v1/workspaces"), api.baseUrl).catch((e) => e);
    expect(error).toMatchObject({ status: 502, message: "Bad gateway" });
  });
});
