import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { json, mockApi, newQueryClient, problem, user } from "@/test/api-mock";
import { QueryClientProvider } from "@tanstack/react-query";
import { UNAUTHORIZED_EVENT, tokenStore } from "./api";
import { AuthProvider, useAuth, useRequireAuth } from "./auth";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/w/abc/projects",
  useSearchParams: () => new URLSearchParams(),
}));

function wrapper(client = newQueryClient()) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
  };
}

const TOKEN = { access_token: "tok-123", token_type: "bearer", expires_in: 3600 };

beforeEach(() => {
  replace.mockClear();
  tokenStore.clear();
});

describe("AuthProvider", () => {
  it("is anonymous without a saved token and asks the engine nothing", async () => {
    const api = mockApi({});
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    expect(api.calls).toHaveLength(0);
  });

  it("recognises a saved token by asking who it belongs to", async () => {
    tokenStore.set("saved", 3600);
    const api = mockApi({ "GET /v1/auth/me": () => user() });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.user?.email).toBe("ada@example.com");
    expect(api.calls[0]!.headers.get("Authorization")).toBe("Bearer saved");
  });

  it("drops a saved token the engine no longer accepts", async () => {
    tokenStore.set("stale", 3600);
    mockApi({ "GET /v1/auth/me": () => problem(401, "expired") });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    expect(tokenStore.get()).toBeNull();
  });

  it("signs in: keeps the token and loads the user", async () => {
    const api = mockApi({
      "POST /v1/auth/login": () => TOKEN,
      "GET /v1/auth/me": () => user(),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await act(async () => {
      await result.current.login("ada@example.com", "correct-horse-9");
    });
    expect(result.current.status).toBe("authenticated");
    expect(tokenStore.get()).toBe("tok-123");
    expect(api.called("POST", "/v1/auth/login")[0]!.body).toEqual({ email: "ada@example.com", password: "correct-horse-9" });
    expect(api.called("GET", "/v1/auth/me")[0]!.headers.get("Authorization")).toBe("Bearer tok-123");
  });

  it("a wrong password throws and leaves nothing behind", async () => {
    mockApi({ "POST /v1/auth/login": () => problem(401, "Invalid email or password") });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await expect(act(() => result.current.login("a@b.co", "nope"))).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(result.current.status).toBe("anonymous");
  });

  it("does not keep a token if loading the user fails right after signing in", async () => {
    mockApi({ "POST /v1/auth/login": () => TOKEN, "GET /v1/auth/me": () => problem(500, "boom") });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await expect(act(() => result.current.login("a@b.co", "pw"))).rejects.toMatchObject({ status: 500 });
    expect(tokenStore.get()).toBeNull();
  });

  it("registers, then signs in with the same details", async () => {
    const api = mockApi({
      "POST /v1/auth/register": () => json(user(), 201),
      "POST /v1/auth/login": () => TOKEN,
      "GET /v1/auth/me": () => user(),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await act(async () => {
      await result.current.register({ email: "ada@example.com", password: "correct-horse-9", displayName: "Ada" });
    });
    expect(api.called("POST", "/v1/auth/register")[0]!.body).toEqual({ email: "ada@example.com", password: "correct-horse-9", display_name: "Ada" });
    expect(result.current.status).toBe("authenticated");
  });

  it("a duplicate email is reported and nobody is signed in", async () => {
    mockApi({ "POST /v1/auth/register": () => problem(409, "Email already registered") });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await expect(act(() => result.current.register({ email: "a@b.co", password: "longenough", displayName: "" }))).rejects.toMatchObject({ status: 409 });
    expect(result.current.status).toBe("anonymous");
  });

  it("logs out: forgets the token and the cached data, and goes to sign in", async () => {
    tokenStore.set("saved", 3600);
    mockApi({ "GET /v1/auth/me": () => user() });
    const client = newQueryClient();
    client.setQueryData(["workspaces"], [{ id: "w" }]);
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    act(() => result.current.logout());
    expect(result.current.status).toBe("anonymous");
    expect(tokenStore.get()).toBeNull();
    expect(client.getQueryData(["workspaces"])).toBeUndefined(); // nothing of the last person stays in memory
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("falls back to anonymous when the engine rejects the token mid-session", async () => {
    tokenStore.set("saved", 3600);
    mockApi({ "GET /v1/auth/me": () => user() });
    const client = newQueryClient();
    client.setQueryData(["workspaces"], [{ id: "w" }]);
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(result.current.status).toBe("anonymous");
    expect(client.getQueryData(["workspaces"])).toBeUndefined();
  });

  it("useAuth needs the provider", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useAuth())).toThrow(/AuthProvider/);
    quiet.mockRestore();
  });
});

describe("useRequireAuth", () => {
  function Probe() {
    return <p>{useRequireAuth()}</p>;
  }

  it("sends a signed-out visitor to sign in and remembers where they were", async () => {
    mockApi({});
    const Wrapper = wrapper();
    render(<Probe />, { wrapper: Wrapper });
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace).toHaveBeenCalledWith(`/login?next=${encodeURIComponent("/w/abc/projects")}`);
  });

  it("lets a signed-in person stay", async () => {
    tokenStore.set("saved", 3600);
    mockApi({ "GET /v1/auth/me": () => user() });
    render(<Probe />, { wrapper: wrapper() });
    expect(await screen.findByText("authenticated")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
