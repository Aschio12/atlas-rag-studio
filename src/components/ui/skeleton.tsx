import { cn } from "@/lib/utils";

/** A grey block that shimmers while content loads. Hidden from screen readers: the page that
 * shows it announces the loading state itself (see LoadingRegion). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        "animate-shimmer rounded-md bg-[linear-gradient(110deg,var(--surface-3)_30%,var(--surface-2)_50%,var(--surface-3)_70%)] bg-[length:200%_100%]",
        className,
      )}
      {...props}
    />
  );
}

/** Wraps skeletons so assistive technology hears one "Loading …" instead of nothing. */
export function LoadingRegion({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
