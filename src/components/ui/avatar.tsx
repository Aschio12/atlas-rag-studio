import { cn } from "@/lib/utils";

const TINTS = [
  "bg-primary-soft text-primary-soft-ink",
  "bg-success-soft text-success",
  "bg-info-soft text-info",
  "bg-warning-soft text-warning",
  "bg-danger-soft text-danger",
];

/** A stable number for a string, so the same name always gets the same colour. */
export function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

export function initials(name: string): string {
  // for an email address, use the name before the @
  const base = name.includes("@") ? name.split("@")[0]! : name;
  const words = base.trim().split(/[\s._-]+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0]![0]!;
  const last = words.length > 1 ? words[words.length - 1]![0]! : "";
  return (first + last).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims = { sm: "size-7 text-[11px]", md: "size-9 text-xs", lg: "size-12 text-base" }[size];
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold",
        TINTS[hash(name) % TINTS.length],
        dims,
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
