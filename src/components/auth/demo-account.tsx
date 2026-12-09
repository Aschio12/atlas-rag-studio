"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { runtimeConfig } from "@/lib/runtime-config";

const never = () => () => {};

/** On a public demo, the read-only account and a button that types it in. */
export function DemoAccount({ onUse }: { onUse: (email: string, password: string) => void }) {
  // the server render has no runtime settings, so it must not show this either
  const email = useSyncExternalStore(never, () => runtimeConfig().demoEmail ?? "", () => "");
  const password = useSyncExternalStore(never, () => runtimeConfig().demoPassword ?? "", () => "");
  if (!email || !password) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
      <p className="text-muted">
        Demo account: <span className="font-mono text-xs break-all">{email}</span>,{" "}
        <span className="font-mono text-xs break-all">{password}</span>
      </p>
      <Button type="button" size="sm" variant="secondary" onClick={() => onUse(email, password)}>
        Use it
      </Button>
    </div>
  );
}
