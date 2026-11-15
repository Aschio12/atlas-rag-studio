import { LogoMark } from "@/components/brand-logo";

/** Shown for the moment it takes to learn whether you are signed in. */
export function RouteSplash({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="grid min-h-dvh place-items-center">
      <span className="sr-only">{label}</span>
      <LogoMark className="size-12 animate-pulse text-primary" />
    </div>
  );
}
