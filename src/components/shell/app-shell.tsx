"use client";

import { Menu } from "lucide-react";
import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useStoredValue } from "@/lib/use-stored";
import { Breadcrumbs } from "./breadcrumbs";
import type { Crumb } from "./nav";
import { Sidebar } from "./sidebar";

const KEY = "atlas.sidebar";

type ShellProps = Omit<React.ComponentProps<typeof Sidebar>, "collapsed" | "onToggleCollapsed" | "onNavigate"> & {
  crumbs: Crumb[];
  children: React.ReactNode;
};

/**
 * The frame around every page after sign-in: a dark sidebar that collapses to an icon rail (and
 * becomes a drawer on small screens), a top bar with breadcrumbs, and the page itself.
 */
export function AppShell({ crumbs, children, ...sidebar }: ShellProps) {
  const [saved, save] = useStoredValue(KEY, "expanded");
  const collapsed = saved === "collapsed";
  const [drawer, setDrawer] = useState(false);
  const toggle = useCallback(() => save(collapsed ? "expanded" : "collapsed"), [collapsed, save]);

  return (
    <div className="flex min-h-dvh">
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh shrink-0 lg:block">
        <Sidebar {...sidebar} collapsed={collapsed} onToggleCollapsed={toggle} />
      </aside>

      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent
          title="Navigation"
          description="Pages in this workspace"
          className="top-0 left-0 h-dvh w-[18.5rem] max-w-[85vw] translate-x-0 translate-y-0 rounded-none border-0 bg-shell p-0 lg:hidden [&>div:first-child]:sr-only"
        >
          <Sidebar {...sidebar} collapsed={false} onNavigate={() => setDrawer(false)} />
        </DialogContent>
      </Dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-bg/80 px-4 backdrop-blur-md sm:px-6">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open navigation" onClick={() => setDrawer(true)}>
            <Menu className="size-5" aria-hidden />
          </Button>
          <Breadcrumbs items={crumbs} className="min-w-0 flex-1" />
        </header>
        <main id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
