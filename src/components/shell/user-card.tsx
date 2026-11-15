import { LogOut } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const PLAN_TONE = { free: "neutral", pro: "lime", enterprise: "violet" } as const;

/** Who is signed in, which plan the workspace is on, and how to leave. */
export function UserCard({
  name,
  email,
  plan,
  collapsed,
  onLogout,
}: {
  name: string;
  email: string;
  plan: string;
  collapsed?: boolean;
  onLogout: () => void;
}) {
  const label = name || email;
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2">
        <Tooltip label={`${label} (${plan})`}>
          <span className="inline-flex">
            <Avatar name={label} size="md" />
          </span>
        </Tooltip>
        <Tooltip label="Log out">
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            className="grid size-9 place-items-center rounded-md text-shell-muted transition-colors hover:bg-shell-raised hover:text-shell-text"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </Tooltip>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-shell-raised p-3">
      <div className="flex items-center gap-3">
        <Avatar name={label} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-shell-text">{label}</p>
          <p className="truncate text-xs text-shell-muted">{email}</p>
        </div>
        <Badge tone={PLAN_TONE[plan as keyof typeof PLAN_TONE] ?? "neutral"} className="uppercase">
          {plan}
        </Badge>
      </div>
      <button
        type="button"
        onClick={onLogout}
        className={cn(
          "flex items-center justify-center gap-2 rounded-md py-1.5 text-xs font-medium",
          "text-shell-muted transition-colors hover:bg-shell-active hover:text-shell-text",
        )}
      >
        <LogOut className="size-3.5" aria-hidden /> Log out
      </button>
    </div>
  );
}
