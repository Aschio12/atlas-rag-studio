import createClient, { type Middleware } from "openapi-fetch";
import { ApiError, fromResponse, networkError } from "./errors";
import type { paths } from "./schema";

export type ApiOptions = {
  baseUrl: string;
  getToken: () => string | null;
  /** Called when the engine says the token is no longer good (not for a failed login). */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
};

const PUBLIC_PATHS = ["/v1/auth/login", "/v1/auth/register"];

/** A typed client for the engine's OpenAPI document. Requests carry the bearer token. */
export function createApi({ baseUrl, getToken, onUnauthorized, fetch: customFetch }: ApiOptions) {
  const client = createClient<paths>({
    baseUrl,
    // Resolved on every call so a test (or a later token) is picked up.
    fetch: (request) => (customFetch ?? globalThis.fetch)(request),
  });

  const auth: Middleware = {
    onRequest({ request }) {
      const token = getToken();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      return request;
    },
    onResponse({ response, request }) {
      if (response.status === 401 && !PUBLIC_PATHS.some((p) => new URL(request.url).pathname === p)) {
        onUnauthorized?.();
      }
      return response;
    },
  };
  client.use(auth);
  return { client, baseUrl, getToken };
}

export type Api = ReturnType<typeof createApi>;

type Result<T> = { data?: T; error?: unknown; response: Response };

/**
 * Turn an openapi-fetch call into its data, or throw an ApiError. Failures to reach the server
 * become network errors; failed responses carry the engine's explanation.
 */
export async function unwrap<T>(call: Promise<Result<T>>, baseUrl: string): Promise<T> {
  let result: Result<T>;
  try {
    result = await call;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw networkError(baseUrl);
  }
  if (result.error !== undefined || !result.response.ok) {
    throw fromResponse(result.response.status, result.error, result.response.headers.get("x-request-id"));
  }
  // 204 No Content has no data; callers of those routes expect void.
  return result.data as T;
}
