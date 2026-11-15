import { cn } from "@/lib/utils";

/** Atlas: a globe held up by its orbit. Drawn with currentColor so it follows its surroundings. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={cn("size-8", className)}>
      <circle cx="16" cy="16" r="9" fill="currentColor" fillOpacity="0.16" />
      <circle cx="16" cy="16" r="9" stroke="currentColor" strokeWidth="2" />
      <path
        d="M4 20c3.5 5 12 8 20 4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
      <ellipse cx="16" cy="16" rx="4" ry="9" stroke="currentColor" strokeWidth="1.6" opacity="0.7" />
      <circle cx="26" cy="9" r="2.6" fill="var(--accent)" />
    </svg>
  );
}

export function Logo({ className, collapsed }: { className?: string; collapsed?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="text-shell-text" />
      {collapsed ? null : (
        <span className="text-lg font-semibold tracking-tight">
          Atlas<span className="text-accent">.</span>
          <span className="font-normal opacity-70">studio</span>
        </span>
      )}
    </span>
  );
}
