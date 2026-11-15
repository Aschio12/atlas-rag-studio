/**
 * The access token, kept in localStorage so a reload does not sign you out.
 *
 * The trade-off, stated plainly: any script running on this page can read localStorage, so an XSS
 * bug would expose the token; an httpOnly cookie would not. The engine issues bearer tokens
 * (short-lived, see `expires_in`) and the UI loads no third-party scripts, which is why this is
 * kept simple. Moving to cookies is a change here and in the engine's auth, not in the pages.
 */
const KEY = "atlas.token";
/** Treat a token as expired this long before it is, so a request never leaves with one about to lapse. */
const SKEW_SECONDS = 10;

type Stored = { token: string; expiresAt: number };
type Listener = () => void;

const listeners = new Set<Listener>();
// Used only when localStorage refuses writes (some private windows): the session then lasts until
// the page is closed.
let memory: Stored | null = null;

function readStorage(): Stored | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    if (typeof parsed.token !== "string" || typeof parsed.expiresAt !== "number") return null;
    return { token: parsed.token, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

function notify() {
  listeners.forEach((listener) => listener());
}

export const tokenStore = {
  /** The token, or null if there is none or it has expired (an expired one is removed). */
  get(now: number = Date.now()): string | null {
    if (typeof window === "undefined") return null;
    const stored = readStorage() ?? memory;
    if (!stored) return null;
    if (stored.expiresAt <= now) {
      tokenStore.clear();
      return null;
    }
    return stored.token;
  },

  set(token: string, expiresInSeconds: number, now: number = Date.now()): void {
    const stored: Stored = { token, expiresAt: now + Math.max(expiresInSeconds - SKEW_SECONDS, 0) * 1000 };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(stored));
      memory = null;
    } catch {
      memory = stored;
    }
    notify();
  },

  clear(): void {
    memory = null;
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      /* nothing was stored */
    }
    notify();
  },

  /** Be told when the token is set or cleared (in this tab). Returns the unsubscribe function. */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
