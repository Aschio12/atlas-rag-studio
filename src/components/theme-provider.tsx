"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { useStoredValue } from "@/lib/use-stored";
import { apply, isChoice, THEME_KEY, type Theme, type ThemeChoice } from "@/lib/theme";

type ThemeContext = {
  choice: ThemeChoice;
  theme: Theme;
  setChoice: (choice: ThemeChoice) => void;
};

const Context = createContext<ThemeContext | null>(null);

const QUERY = "(prefers-color-scheme: dark)";

function subscribeSystem(listener: () => void) {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [stored, store] = useStoredValue(THEME_KEY, "system");
  const choice: ThemeChoice = isChoice(stored) ? stored : "system";
  // "system" follows the operating system while the page is open.
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
  const theme: Theme = choice === "system" ? (systemDark ? "dark" : "light") : choice;

  // The inline script in <head> sets the attribute before first paint; this keeps it in step after.
  useEffect(() => apply(theme), [theme]);

  const setChoice = useCallback((next: ThemeChoice) => store(next), [store]);
  const value = useMemo(() => ({ choice, theme, setChoice }), [choice, theme, setChoice]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useTheme(): ThemeContext {
  const value = useContext(Context);
  if (!value) throw new Error("useTheme needs a ThemeProvider");
  return value;
}
