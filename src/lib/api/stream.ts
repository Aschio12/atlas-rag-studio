import { API_URL } from "./config";
import { tokenStore } from "./token";

/** Streams (answers, job progress, run events) go through fetch, so they add the token by hand. */
export function authHeaders(): Record<string, string> {
  const token = tokenStore.get();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const streamUrl = (path: string) => `${API_URL}${path}`;
