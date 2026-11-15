"use client";

import {
  Bell,
  BookOpen,
  FolderKanban,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";

const SWATCHES: { group: string; tokens: { name: string; note: string }[] }[] = [
  {
    group: "Surfaces",
    tokens: [
      { name: "bg", note: "page canvas" },
      { name: "surface", note: "cards" },
      { name: "surface-2", note: "quiet areas" },
      { name: "surface-3", note: "chips, hover" },
      { name: "border", note: "hairlines" },
    ],
  },
  {
    group: "Text",
    tokens: [
      { name: "text", note: "body" },
      { name: "muted", note: "secondary" },
      { name: "faint", note: "placeholders" },
    ],
  },
  {
    group: "Brand",
    tokens: [
      { name: "primary", note: "violet: active, links" },
      { name: "primary-soft", note: "violet tint" },
      { name: "accent", note: "lime: the one big action" },
      { name: "shell", note: "sidebar" },
    ],
  },
  {
    group: "Status",
    tokens: [
      { name: "success", note: "ready" },
      { name: "warning", note: "needs a look" },
      { name: "danger", note: "failed" },
      { name: "info", note: "running" },
    ],
  },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-5">
      <h2 id={id} className="border-b border-border pb-2 text-lg font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function DesignPage() {
  const [loading, setLoading] = useState(false);

  return (
    <main id="content" tabIndex={-1} className="mx-auto flex max-w-5xl flex-col gap-12 px-5 py-10 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 rounded-lg bg-shell px-4 py-3 text-shell-text">
          <Logo />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted">Theme</span>
          <ThemeToggle />
        </div>
      </header>

      <PageHeader
        title="Design system"
        description="Tokens and components of Atlas Studio. Everything below follows the theme toggle."
      />

      <Section id="colour" title="Colour">
        <div className="grid gap-6 sm:grid-cols-2">
          {SWATCHES.map((group) => (
            <div key={group.group} className="flex flex-col gap-2">
              <h3 className="text-sm font-medium text-muted">{group.group}</h3>
              <ul className="grid grid-cols-2 gap-2">
                {group.tokens.map((t) => (
                  <li key={t.name} className="flex items-center gap-2.5 rounded-md border border-border bg-surface p-2">
                    <span
                      aria-hidden
                      className="size-8 shrink-0 rounded-md border border-border-strong"
                      style={{ background: `var(--color-${t.name})` }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-xs">{t.name}</span>
                      <span className="block truncate text-xs text-muted">{t.note}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card variant="hero" className="relative overflow-hidden p-6">
            <div aria-hidden className="orb absolute -top-6 -right-6 size-32 opacity-90" />
            <p className="text-sm opacity-70">Hero gradient</p>
            <p className="mt-6 max-w-[16rem] text-2xl font-semibold tracking-tight text-balance">
              Ask your documents anything.
            </p>
          </Card>
          <div className="relative overflow-hidden rounded-lg bg-shell p-6">
            <div aria-hidden className="orb absolute right-8 -bottom-10 size-28 opacity-80" />
            <Card variant="glass" className="relative max-w-[16rem] p-4 text-shell-text">
              <p className="text-xs opacity-70">Glass on the shell</p>
              <p className="mt-1 text-sm font-medium">Frosted panels for chat and inspectors.</p>
            </Card>
          </div>
        </div>
      </Section>

      <Section id="type" title="Typography">
        <div className="flex flex-col gap-2">
          <p className="text-3xl font-semibold tracking-tight">With what do you want to work today?</p>
          <p className="text-xl font-semibold tracking-tight">Section heading, 20 px</p>
          <p className="text-base">Body text at 16 px keeps long answers easy to read and to cite.</p>
          <p className="text-sm text-muted">Secondary text, 14 px, for descriptions and metadata.</p>
          <p className="font-mono text-xs text-muted">mono 12 px · req_7f3a9c · answer@1#3f2a9c1d</p>
        </div>
      </Section>

      <Section id="buttons" title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="accent">
            <Plus className="size-4" aria-hidden /> New project
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">
            <Trash2 className="size-4" aria-hidden /> Delete
          </Button>
          <span className="rounded-lg bg-shell p-2">
            <Button variant="shell">On the shell</Button>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button size="lg">Large</Button>
          <Tooltip label="Notifications" side="bottom">
            <Button size="icon" variant="outline" aria-label="Notifications">
              <Bell className="size-4" aria-hidden />
            </Button>
          </Tooltip>
          <Button disabled>Disabled</Button>
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1600);
            }}
          >
            {loading ? "Saving" : "Click for loading"}
          </Button>
        </div>
      </Section>

      <Section id="forms" title="Forms">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name" hint="Shown on the home page.">
            <Input placeholder="Support handbook" />
          </Field>
          <Field label="Email" error="Enter a valid email address.">
            <Input defaultValue="ada@" />
          </Field>
          <Field label="Chunking">
            <Select defaultValue="recursive">
              <option value="recursive">Recursive</option>
              <option value="fixed">Fixed size</option>
              <option value="parent_child">Parent and child</option>
            </Select>
          </Field>
          <Field label="Description">
            <Textarea placeholder="What lives in this project?" />
          </Field>
        </div>
      </Section>

      <Section id="badges" title="Badges and avatars">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>neutral</Badge>
          <Badge tone="violet">violet</Badge>
          <Badge tone="lime">lime</Badge>
          <Badge tone="success" dot>ready</Badge>
          <Badge tone="info" dot>indexing</Badge>
          <Badge tone="warning" dot>retrying</Badge>
          <Badge tone="danger" dot>failed</Badge>
          <Badge tone="outline">outline</Badge>
        </div>
        <div className="flex items-center gap-3">
          <Avatar name="Ada Lovelace" size="sm" />
          <Avatar name="Grace Hopper" />
          <Avatar name="alan@example.com" size="lg" />
        </div>
      </Section>

      <Section id="cards" title="Cards">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card interactive>
            <CardHeader>
              <span className="grid size-10 place-items-center rounded-md bg-primary-soft text-primary-soft-ink">
                <BookOpen className="size-5" aria-hidden />
              </span>
              <CardTitle className="mt-2">Handbook</CardTitle>
              <CardDescription>Policies and onboarding.</CardDescription>
            </CardHeader>
            <CardFooter>
              <Badge>34 files</Badge>
            </CardFooter>
          </Card>
          <Card variant="flat">
            <CardHeader>
              <CardTitle>Flat</CardTitle>
              <CardDescription>For quiet groupings.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted">No border, no shadow.</CardContent>
          </Card>
          <Card variant="glass" className="bg-shell p-0">
            <CardHeader>
              <CardTitle className="text-shell-text">Glass</CardTitle>
              <CardDescription className="text-shell-muted">Over a dark ground.</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </Section>

      <Section id="tabs" title="Tabs">
        <Tabs defaultValue="agents">
          <TabsList variant="cards">
            {[
              ["agents", "My agents", Sparkles],
              ["teams", "AI teams", FolderKanban],
              ["import", "Import", Upload],
              ["search", "Search", Search],
            ].map(([value, label, Icon]) => {
              const I = Icon as typeof Sparkles;
              return (
                <TabsTrigger key={value as string} variant="cards" value={value as string}>
                  <I className="size-5 text-primary" aria-hidden /> {label as string}
                </TabsTrigger>
              );
            })}
          </TabsList>
          <TabsContent value="agents">Agents and their recent runs show here.</TabsContent>
          <TabsContent value="teams">Teams of a researcher, a critic and a writer.</TabsContent>
          <TabsContent value="import">Drop files or paste a link.</TabsContent>
          <TabsContent value="search">Search across everything.</TabsContent>
        </Tabs>
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTrigger value="a">Overview</TabsTrigger>
            <TabsTrigger value="b">Sources</TabsTrigger>
            <TabsTrigger value="c">Settings</TabsTrigger>
          </TabsList>
          <TabsContent value="a">The quiet underline variant, for inside a page.</TabsContent>
          <TabsContent value="b">Where the documents came from.</TabsContent>
          <TabsContent value="c">Rename, tags, danger zone.</TabsContent>
        </Tabs>
      </Section>

      <Section id="overlays" title="Dialog, menu and toast">
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Open dialog</Button>
            </DialogTrigger>
            <DialogContent title="New project" description="A project holds documents that are searched together.">
              <Field label="Name">
                <Input placeholder="Support handbook" />
              </Field>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="ghost">Cancel</Button>
                </DialogClose>
                <Button variant="accent">Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More actions">
                <MoreHorizontal className="size-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Project</DropdownMenuLabel>
              <DropdownMenuItem>Open</DropdownMenuItem>
              <DropdownMenuItem>Rename</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem tone="danger">Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="secondary" onClick={() => toast.success("Project created")}>
            Success toast
          </Button>
          <Button variant="secondary" onClick={() => toast.error("Could not reach the server")}>
            Error toast
          </Button>
        </div>
      </Section>

      <Section id="states" title="Loading, empty and error states">
        <div className="grid gap-4 md:grid-cols-3">
          <LoadingRegion label="Loading projects" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
            <Skeleton className="h-10 w-10 rounded-md" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Spinner className="mt-1 size-4 text-muted" />
          </LoadingRegion>
          <EmptyState
            icon={<FolderKanban className="size-6" aria-hidden />}
            title="No projects yet"
            description="Create one to start adding documents."
            action={
              <Button variant="accent" size="sm">
                <Plus className="size-4" aria-hidden /> New project
              </Button>
            }
          />
          <ErrorState
            message="The server did not answer. Check that the engine is running."
            detail="request 7f3a9c1d"
            onRetry={() => toast("Trying again")}
          />
        </div>
      </Section>
    </main>
  );
}
