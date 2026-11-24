"use client";

import { MessageSquareText, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { describe } from "@/lib/api/errors";
import { useCollections, useConversation, useConversations } from "@/lib/api/hooks";
import { fromMessage, fromTurn, type AnswerView, type ViewerTarget } from "@/lib/answer-view";
import { followUps, starterQuestions } from "@/lib/suggestions";
import { useChat, type SendOptions } from "@/lib/use-chat";
import { Composer } from "./composer";
import { ConversationList } from "./conversation-list";
import { DocumentViewer } from "./document-viewer";
import { RetrievalInspector } from "./inspector";
import { AssistantMessage, UserMessage } from "./message";

/** The conversation is in the address (`?c=`), so a reload or a shared link lands on it. */
export function ChatPage({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const conversationId = params.get("c");
  const go = useCallback((id: string | null) => router.replace(id ? `${pathname}?c=${id}` : pathname), [router, pathname]);

  const collections = useCollections(workspaceId);
  const conversation = useConversation(workspaceId, conversationId);
  const chat = useChat(workspaceId, conversationId, go);
  const [viewing, setViewing] = useState<ViewerTarget | null>(null);
  const [inspecting, setInspecting] = useState<AnswerView | null>(null);
  const lastSend = useRef<{ content: string; options: SendOptions } | null>(null);

  const send = useCallback(
    (content: string, options: SendOptions = {}) => {
      lastSend.current = { content, options };
      void chat.send(content, options);
    },
    [chat],
  );

  const retry = useCallback(() => {
    const last = lastSend.current;
    if (last) send(last.content, last.options);
  }, [send]);

  const choose = (id: string | null) => {
    chat.reset();
    setViewing(null);
    setInspecting(null);
    go(id);
  };

  // keep the newest words in view, unless the reader scrolled up to read something
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const messages = conversation.data?.messages ?? [];
  const progress = chat.turn?.text.length ?? 0;
  useEffect(() => {
    if (stuck.current) end.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, progress, chat.turn?.steps.length, chat.turn?.status]);

  const asked = messages.filter((m) => m.role === "user").map((m) => m.content);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const starters = useMemo(() => starterQuestions(collections.data ?? []), [collections.data]);
  const scopes = (collections.data ?? []).map((c) => ({ id: c.id, name: c.name }));
  const noDocuments = collections.isSuccess && starters.length === 0;
  const empty = messages.length === 0 && !chat.turn;

  return (
    <div className="grid h-[calc(100dvh-8.5rem)] min-h-[30rem] gap-4 md:grid-cols-[16rem_1fr]">
      <ConversationList workspaceId={workspaceId} activeId={conversationId} onSelect={choose} onNew={() => choose(null)} className="hidden md:flex" />

      <section aria-label="Chat" className="flex min-h-0 flex-col rounded-xl border border-border bg-surface-2">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 md:hidden">
          <MessageSquareText aria-hidden className="size-4 text-muted" />
          <ConversationPicker workspaceId={workspaceId} activeId={conversationId} onSelect={choose} />
        </div>

        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
          }}
          role="log"
          aria-label="Conversation"
          aria-live="off"
          className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6"
        >
          {conversationId && conversation.isPending && !chat.turn ? (
            <div className="flex flex-col gap-4" role="status" aria-label="Loading the conversation">
              <Skeleton className="ml-auto h-10 w-1/2" />
              <Skeleton className="h-28 w-4/5" />
            </div>
          ) : conversation.isError && !chat.turn ? (
            <ErrorState title="Could not open this conversation" message={describe(conversation.error).message} onRetry={() => conversation.refetch()} />
          ) : empty ? (
            collections.isPending ? (
              <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-10" role="status" aria-label="Loading your projects">
                <Skeleton className="size-16 rounded-full" />
                <Skeleton className="h-6 w-64" />
                <Skeleton className="h-9 w-80" />
              </div>
            ) : collections.isError ? (
              <ErrorState title="Could not load your projects" message={describe(collections.error).message} onRetry={() => collections.refetch()} />
            ) : noDocuments ? (
              <EmptyState
                icon={<MessageSquareText className="size-5" />}
                title="Add a document to start asking"
                description="Answers come from the documents in your projects, with a source for every claim."
                action={<Button asChild><Link href={`/w/${workspaceId}/projects`}>Go to projects</Link></Button>}
                className="mx-auto max-w-lg"
              />
            ) : (
              <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 py-10 text-center">
                <span aria-hidden className="orb size-16" />
                <div>
                  <h2 className="text-xl font-semibold tracking-tight">Ask your documents anything</h2>
                  <p className="mt-1 text-sm text-muted">Every answer cites where it came from. Click a number to read the passage.</p>
                </div>
                <ul aria-label="Suggested questions" className="flex flex-wrap justify-center gap-2">
                  {starters.map((q) => (
                    <li key={q}>
                      <button type="button" onClick={() => send(q)} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3.5 py-2 text-left text-sm transition-colors hover:bg-primary-soft">
                        <Sparkles aria-hidden className="size-3.5 text-primary" /> {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-6">
              {messages.map((m) =>
                m.role === "user" ? (
                  <UserMessage key={m.id} text={m.content} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    view={fromMessage(m)}
                    workspaceId={workspaceId}
                    conversationId={conversationId}
                    onOpenSource={setViewing}
                    onInspect={setInspecting}
                    onAsk={send}
                    followUps={m.id === lastAssistant?.id && !chat.busy ? followUps(fromMessage(m).related, asked) : []}
                  />
                ),
              )}
              {chat.turn ? (
                <>
                  <UserMessage text={chat.turn.question} />
                  <AssistantMessage
                    view={fromTurn(chat.turn)}
                    workspaceId={workspaceId}
                    conversationId={conversationId}
                    onOpenSource={setViewing}
                    onInspect={setInspecting}
                    onRetry={retry}
                    live
                  />
                </>
              ) : null}
              <div ref={end} />
            </div>
          )}
        </div>

        <p className="sr-only" role="status">
          {chat.turn?.status === "streaming" || chat.turn?.status === "waiting" ? "Answering…" : chat.turn?.status === "error" ? "The answer failed." : ""}
        </p>

        <div className="border-t border-border p-3 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <Composer busy={!!chat.busy} onSend={send} onStop={chat.stop} scopes={scopes} disabled={noDocuments} />
          </div>
        </div>
      </section>

      <DocumentViewer workspaceId={workspaceId} target={viewing} onClose={() => setViewing(null)} />
      <RetrievalInspector workspaceId={workspaceId} conversationId={conversationId} view={inspecting} onClose={() => setInspecting(null)} />
    </div>
  );
}

function ConversationPicker({ workspaceId, activeId, onSelect }: { workspaceId: string; activeId: string | null; onSelect: (id: string | null) => void }) {
  const conversations = useConversations(workspaceId);
  return (
    <Select aria-label="Conversation" value={activeId ?? ""} onChange={(e) => onSelect(e.target.value || null)} className="h-8 flex-1 py-0 text-sm">
      <option value="">New chat</option>
      {conversations.data?.map((c) => (
        <option key={c.id} value={c.id}>{c.title.trim() || "Untitled chat"}</option>
      ))}
    </Select>
  );
}
