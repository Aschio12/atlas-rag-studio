"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

/**
 * A panel that slides in from the right edge: for reading a document or inspecting an answer
 * without leaving the page. Like a dialog it needs a title and a description for screen readers;
 * `modal={false}` on the Sheet lets the page behind stay usable.
 */
export function SheetContent({
  title,
  description,
  className,
  children,
  actions,
  hideHeader,
  ...props
}: Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "title"> & {
  title: string;
  description: string;
  /** Buttons shown next to the close button. */
  actions?: React.ReactNode;
  /** Keep the title for screen readers but do not show the header. */
  hideHeader?: boolean;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 animate-fade bg-[rgb(19_17_29/0.45)]" />
      <DialogPrimitive.Content
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 flex w-[min(100vw,40rem)] animate-slide-in flex-col",
          "border-l border-border bg-surface shadow-float focus:outline-none",
          className,
        )}
        {...props}
      >
        <header className={cn("flex items-start gap-3 border-b border-border px-5 py-4", hideHeader && "sr-only")}>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <DialogPrimitive.Title className="truncate text-base font-semibold tracking-tight">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="text-sm text-muted">{description}</DialogPrimitive.Description>
          </div>
          {actions}
          <DialogPrimitive.Close aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-3 hover:text-text">
            <X aria-hidden className="size-4" />
          </DialogPrimitive.Close>
        </header>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
