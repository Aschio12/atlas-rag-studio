"use client";

import { Toaster as Sonner, toast } from "sonner";
import { useTheme } from "@/components/theme-provider";

export { toast };

/** Toasts in the theme's colours. Mount once, near the root. */
export function Toaster() {
  const { theme } = useTheme();
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-lg !border !border-border !bg-surface !text-text !shadow-pop !font-sans",
          description: "!text-muted",
        },
      }}
    />
  );
}
