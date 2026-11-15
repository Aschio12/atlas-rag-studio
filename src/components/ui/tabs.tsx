"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = TabsPrimitive.Root;

/** `cards` is the workspace hub look (big tiles); `underline` is the quiet one for inside pages. */
export function TabsList({
  variant = "underline",
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & { variant?: "cards" | "underline" }) {
  return (
    <TabsPrimitive.List
      data-variant={variant}
      className={cn(
        variant === "cards"
          ? "grid grid-cols-2 gap-3 lg:grid-cols-4"
          : "flex gap-1 border-b border-border",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  variant = "underline",
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger> & { variant?: "cards" | "underline" }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        variant === "cards"
          ? "flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3.5 text-left " +
              "text-sm font-medium text-muted shadow-card transition-colors hover:border-border-strong " +
              "hover:text-text data-[state=active]:border-primary data-[state=active]:text-text " +
              "data-[state=active]:ring-2 data-[state=active]:ring-primary/25"
          : "-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted " +
              "transition-colors hover:text-text data-[state=active]:border-primary data-[state=active]:text-text",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn("mt-5 animate-fade", className)} {...props} />;
}
