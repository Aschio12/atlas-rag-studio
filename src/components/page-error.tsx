"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";

/** What a page shows when it crashed while rendering (not when a request failed: those have their own states). */
export function PageError({ error, reset, home }: { error: Error & { digest?: string }; reset: () => void; home?: string }) {
  useEffect(() => {
    console.error(error); // the browser console is where a developer will look
  }, [error]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16">
      <ErrorState
        title="This page hit a problem"
        message="Something broke while showing this page. Your data is safe. Try again, or go back to the start."
        detail={error.digest ? `reference ${error.digest}` : undefined}
        onRetry={reset}
      />
      {home ? (
        <Button asChild variant="ghost">
          <a href={home}>Go to the start</a>
        </Button>
      ) : null}
    </div>
  );
}
