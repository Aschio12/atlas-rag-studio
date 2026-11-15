import { BookOpen, Briefcase, FileText, FlaskConical, Lightbulb, Scale, Table2, Users } from "lucide-react";
import { hash } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const ICONS = [BookOpen, Briefcase, Scale, FileText, FlaskConical, Table2, Users, Lightbulb];
const TINTS = [
  "bg-primary-soft text-primary-soft-ink",
  "bg-success-soft text-success",
  "bg-info-soft text-info",
  "bg-warning-soft text-warning",
];

/** A stable icon and tint for a project, so each one is recognisable at a glance. */
export function ProjectIcon({ name, className }: { name: string; className?: string }) {
  const h = hash(name);
  const Icon = ICONS[h % ICONS.length]!;
  return (
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-lg", TINTS[(h >> 3) % TINTS.length], className)}>
      <Icon className="size-5" />
    </span>
  );
}
