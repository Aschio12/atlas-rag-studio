"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Map<string, Set<() => void>>();
// Used when localStorage refuses writes, so the value still changes for this visit.
const memory = new Map<string, string>();

function read(key: string, fallback: string): string {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function notify(key: string) {
  listeners.get(key)?.forEach((listener) => listener());
}

/**
 * A string kept in localStorage, readable during render. It is a "store" in React's sense
 * (`useSyncExternalStore`), so the server renders the fallback, the browser then shows the saved
 * value without a flash of wrong state, and other tabs' changes arrive through the storage event.
 */
export function useStoredValue(key: string, fallback: string): [string, (value: string) => void] {
  const subscribe = useCallback(
    (listener: () => void) => {
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key === key) listener();
      };
      window.addEventListener("storage", onStorage);
      return () => {
        set.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(
    subscribe,
    () => read(key, fallback),
    () => fallback,
  );
  const set = useCallback(
    (next: string) => {
      try {
        window.localStorage.setItem(key, next);
        memory.delete(key);
      } catch {
        memory.set(key, next);
      }
      notify(key);
    },
    [key],
  );
  return [value, set];
}
