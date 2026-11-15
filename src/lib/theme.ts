export type Theme = "light" | "dark";
export type ThemeChoice = Theme | "system";

export const THEME_KEY = "atlas.theme";

export function isChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

export function readChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return isChoice(stored) ? stored : "system";
  } catch {
    return "system"; // storage can be blocked (private windows): fall back to the system setting
  }
}

export function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function resolve(choice: ThemeChoice): Theme {
  return choice === "system" ? systemTheme() : choice;
}

export function apply(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
}

export function saveChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    /* not persisted, still applied for this visit */
  }
}

/**
 * Runs in <head> before the first paint so a dark-mode user never sees a white flash. It repeats
 * the logic above in plain JavaScript because it cannot import anything.
 */
export const THEME_SCRIPT = `(function(){try{var c=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(c!=="light"&&c!=="dark")c=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",c)}catch(e){document.documentElement.setAttribute("data-theme","light")}})()`;
