/**
 * Where to go after signing in. The value comes from the address bar (`?next=`), so it is
 * untrusted: only a path on this site is allowed, never another origin (an open redirect).
 */
export function safeNext(next: string | null | undefined, fallback = "/w"): string {
  if (!next || !next.startsWith("/")) return fallback;
  if (next.startsWith("//") || next.startsWith("/\\")) return fallback; // protocol-relative
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  if (next.startsWith("/login") || next.startsWith("/register")) return fallback;
  return next;
}
