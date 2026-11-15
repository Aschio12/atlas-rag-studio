const KEY = "atlas.workspace";

/** The workspace opened last, so signing in lands you where you were. */
export function lastWorkspace(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberWorkspace(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* not remembered */
  }
}
