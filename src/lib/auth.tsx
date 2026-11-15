"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, tokenStore, UNAUTHORIZED_EVENT, unwrap } from "./api";
import type { components } from "./api/schema";

export type User = components["schemas"]["UserOut"];
type Status = "loading" | "anonymous" | "authenticated";

type AuthContext = {
  status: Status;
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: { email: string; password: string; displayName: string }) => Promise<void>;
  logout: () => void;
};

const Context = createContext<AuthContext | null>(null);

async function fetchMe(): Promise<User> {
  return unwrap(api.client.GET("/v1/auth/me"), api.baseUrl);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [state, setState] = useState<{ status: Status; user: User | null }>({ status: "loading", user: null });

  // On load: if there is a saved token, ask the engine who it belongs to.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tokenStore.get()) return setState({ status: "anonymous", user: null });
      try {
        const user = await fetchMe();
        if (!cancelled) setState({ status: "authenticated", user });
      } catch {
        // an invalid token is already cleared by the client; a network failure also lands here
        if (!cancelled) setState({ status: "anonymous", user: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // The engine rejected the token (expired, revoked) while the app was open.
  useEffect(() => {
    const onUnauthorized = () => {
      queryClient.clear();
      setState({ status: "anonymous", user: null });
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [queryClient]);

  const login = useCallback(async (email: string, password: string) => {
    const token = await unwrap(api.client.POST("/v1/auth/login", { body: { email, password } }), api.baseUrl);
    tokenStore.set(token.access_token, token.expires_in);
    try {
      setState({ status: "authenticated", user: await fetchMe() });
    } catch (error) {
      tokenStore.clear();
      throw error;
    }
  }, []);

  const register = useCallback(
    async ({ email, password, displayName }: { email: string; password: string; displayName: string }) => {
      await unwrap(
        api.client.POST("/v1/auth/register", { body: { email, password, display_name: displayName } }),
        api.baseUrl,
      );
      await login(email, password);
    },
    [login],
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    queryClient.clear();
    setState({ status: "anonymous", user: null });
    router.replace("/login");
  }, [queryClient, router]);

  const value = useMemo(() => ({ ...state, login, register, logout }), [state, login, register, logout]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth(): AuthContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAuth needs an AuthProvider");
  return value;
}

/** Keeps signed-out visitors out: sends them to sign in, and back here afterwards. */
export function useRequireAuth(): Status {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status === "anonymous") {
      const here = pathname + (typeof window !== "undefined" ? window.location.search : "");
      router.replace(`/login?next=${encodeURIComponent(here)}`);
    }
  }, [status, router, pathname]);
  return status;
}
