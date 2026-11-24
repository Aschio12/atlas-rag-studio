"use client";

import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { DocumentText } from "@/components/chat/document-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { describe } from "@/lib/api/errors";
import { useChunks, useParsed } from "@/lib/api/hooks";
import type { Chunk } from "@/lib/api/types";
import { plural, truncate } from "@/lib/format";

export type InspectedDocument = { id: string; title: string };

const PAGE_SIZE = 15;

/**
 * What the engine made of a document (Phase 8.8): the parsed text it read, with its pages and
 * headings, and the chunks it cut that text into, which are what searches match. A chunk can be
 * shown in its place in the text.
 */
export function DocumentInspector({
  workspaceId,
  collectionId,
  document,
  onClose,
}: {
  workspaceId: string;
  collectionId: string;
  document: InspectedDocument | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!document} onOpenChange={(open) => !open && onClose()}>
      {document ? (
        <SheetContent title={document.title} description="The text the engine read, and the passages it made from it." className="w-[min(100vw,52rem)]">
          <Body workspaceId={workspaceId} collectionId={collectionId} document={document} />
        </SheetContent>
      ) : null}
    </Sheet>
  );
}

function Body({ workspaceId, collectionId, document }: { workspaceId: string; collectionId: string; document: InspectedDocument }) {
  const [tab, setTab] = useState("text");
  const [focus, setFocus] = useState<{ start: number; end: number } | null>(null);
  return (
    <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
      <TabsList className="px-5" aria-label="What to look at">
        <TabsTrigger value="text">Parsed text</TabsTrigger>
        <TabsTrigger value="chunks">Chunks</TabsTrigger>
      </TabsList>
      <TabsContent value="text" className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <ParsedText workspaceId={workspaceId} collectionId={collectionId} documentId={document.id} focus={focus} />
      </TabsContent>
      <TabsContent value="chunks" className="mt-0 min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <ChunkBrowser
          workspaceId={workspaceId}
          collectionId={collectionId}
          documentId={document.id}
          onShow={(chunk) => {
            setFocus({ start: chunk.char_start, end: chunk.char_end });
            setTab("text");
          }}
        />
      </TabsContent>
    </Tabs>
  );
}

function ParsedText({ workspaceId, collectionId, documentId, focus }: { workspaceId: string; collectionId: string; documentId: string; focus: { start: number; end: number } | null }) {
  const parsed = useParsed(workspaceId, collectionId, documentId);
  if (parsed.isPending) {
    return (
      <div className="flex flex-col gap-2" role="status" aria-label="Loading the parsed text">
        {Array.from({ length: 7 }, (_, i) => <Skeleton key={i} className="h-4" style={{ width: `${65 + ((i * 17) % 35)}%` }} />)}
      </div>
    );
  }
  if (parsed.isError) return <ErrorState title="No parsed text yet" message={describe(parsed.error).message} onRetry={() => parsed.refetch()} />;
  const d = parsed.data;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        <Badge>{d.characters.toLocaleString("en-US")} characters</Badge>
        <Badge>{plural(d.pages.length, "page")}</Badge>
        <Badge>{plural(d.headings.length, "heading")}</Badge>
      </div>
      {d.warnings.length > 0 ? (
        <ul aria-label="Parsing warnings" className="flex flex-col gap-1 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          {d.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      ) : null}
      <DocumentText
        key={focus ? `${focus.start}-${focus.end}` : "top"}
        text={d.text ?? ""}
        pages={d.pages}
        headings={d.headings}
        target={focus ? { charStart: focus.start, charEnd: focus.end, passages: [{ char_start: focus.start, char_end: focus.end }] } : undefined}
      />
    </div>
  );
}

const KINDS = [
  { value: "", label: "All" },
  { value: "chunk", label: "Plain chunks" },
  { value: "parent", label: "Parents" },
  { value: "child", label: "Children" },
] as const;

function ChunkBrowser({ workspaceId, collectionId, documentId, onShow }: { workspaceId: string; collectionId: string; documentId: string; onShow: (chunk: Chunk) => void }) {
  const [kind, setKind] = useState<"" | "chunk" | "parent" | "child">("");
  const [offset, setOffset] = useState(0);
  const chunks = useChunks(workspaceId, collectionId, documentId, { kind: kind || undefined, limit: PAGE_SIZE, offset });
  if (chunks.isPending) return <div className="flex flex-col gap-3" role="status" aria-label="Loading the chunks"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (chunks.isError) return <ErrorState title="Can't load the chunks" message={describe(chunks.error).message} onRetry={() => chunks.refetch()} />;
  const { items, total } = chunks.data;
  const last = Math.min(offset + PAGE_SIZE, total);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted" aria-live="polite">{total === 0 ? "No chunks" : `${offset + 1}–${last} of ${plural(total, "chunk")}`}</p>
        <label className="flex items-center gap-2 text-xs font-medium">
          Show
          <Select value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setOffset(0); }} className="h-8 w-auto py-0 text-xs">
            {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </Select>
        </label>
      </div>
      {items.length === 0 ? (
        <EmptyState title="Nothing to show" description="This document has no chunks of that kind." />
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((c) => <ChunkCard key={`${c.id ?? c.ordinal}-${c.kind}`} chunk={c} onShow={() => onShow(c)} />)}
        </ol>
      )}
      <div className="flex justify-between">
        <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(offset - PAGE_SIZE, 0))}><ChevronLeft aria-hidden className="size-4" /> Previous</Button>
        <Button variant="outline" size="sm" disabled={last >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next <ChevronRight aria-hidden className="size-4" /></Button>
      </div>
    </div>
  );
}

function ChunkCard({ chunk, onShow }: { chunk: Chunk; onShow: () => void }) {
  const [open, setOpen] = useState(false);
  const long = chunk.text.length > 320;
  return (
    <li className="rounded-lg border border-border bg-surface p-3">
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-semibold">#{chunk.ordinal + 1}</span>
        {chunk.kind !== "chunk" ? <Badge tone="violet">{chunk.kind}</Badge> : null}
        <span className="text-muted">{chunk.token_count.toLocaleString("en-US")} tokens</span>
        {chunk.page ? <span className="text-muted">page {chunk.page}</span> : null}
        {chunk.heading_path.length ? <span className="truncate text-muted">{chunk.heading_path.join(" › ")}</span> : null}
        <Button variant="ghost" size="sm" onClick={onShow} className="ml-auto h-7 px-2 text-xs"><ArrowRight aria-hidden className="size-3.5" /> Show in text</Button>
      </div>
      <p className="text-sm break-words whitespace-pre-wrap">{open || !long ? chunk.text : truncate(chunk.text, 320)}</p>
      {long ? <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-xs font-medium text-primary hover:underline">{open ? "Show less" : "Show the whole chunk"}</button> : null}
      {chunk.summary || chunk.keywords.length || chunk.questions.length ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-border pt-2 text-xs">
          {chunk.summary ? <><dt className="font-medium text-muted">Summary</dt><dd>{chunk.summary}</dd></> : null}
          {chunk.keywords.length ? <><dt className="font-medium text-muted">Keywords</dt><dd>{chunk.keywords.join(", ")}</dd></> : null}
          {chunk.questions.length ? <><dt className="font-medium text-muted">Answers</dt><dd>{chunk.questions.join(" · ")}</dd></> : null}
        </dl>
      ) : null}
    </li>
  );
}
