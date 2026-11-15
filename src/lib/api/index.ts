import { API_URL } from "./config";
import { createApi, unwrap } from "./client";
import { tokenStore } from "./token";

export const UNAUTHORIZED_EVENT = "atlas:unauthorized";

/** The app's one client: it reads the saved token and announces when the engine rejects it. */
export const api = createApi({
  baseUrl: API_URL,
  getToken: () => tokenStore.get(),
  onUnauthorized: () => {
    tokenStore.clear();
    if (typeof window !== "undefined") window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  },
});

export { API_URL, tokenStore, unwrap };
