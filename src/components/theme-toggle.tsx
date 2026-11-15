"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import type { ThemeChoice } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "system", label: "System", icon: Monitor },
  { value: "dark", label: "Dark", icon: Moon },
];

/** Light / System / Dark. `onShell` styles it for the always-dark sidebar. */
export function ThemeToggle({ onShell, className }: { onShell?: boolean; className?: string }) {
  const { choice, setChoice } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={cn(
        "inline-flex rounded-full p-0.5",
        onShell ? "bg-shell-raised" : "bg-surface-3",
        className,
      )}
    >
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = choice === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setChoice(value)}
            className={cn(
              "grid size-7 place-items-center rounded-full transition-colors",
              active
                ? onShell
                  ? "bg-shell-active text-shell-text"
                  : "bg-surface text-text shadow-card"
                : onShell
                  ? "text-shell-muted hover:text-shell-text"
                  : "text-muted hover:text-text",
            )}
          >
            <Icon className="size-3.5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
