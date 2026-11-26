"use client";

import { Eraser, FlaskConical, Sparkles } from "lucide-react";
import { useState } from "react";
import { Composer } from "@/components/chat/composer";
import { DocumentViewer } from "@/components/chat/document-viewer";
import { RetrievalInspector } from "@/components/chat/inspector";
import { AssistantMessage, UserMessage } from "@/components/chat/message";
import { Button } from "@/components/ui/button";
import type { AgentDraft } from "@/lib/agent-draft";
import { fromTurn, type AnswerView, type ViewerTarget } from "@/lib/answer-view";
import { useTestChat } from "@/lib/use-test-chat";

/** The right-hand side of the builder: ask the agent as the form describes it right now. */
export function TestChat({ workspaceId, draft, hasReranker, invalid }: { workspaceId: string; draft: AgentDraft; hasReranker: boolean; invalid?: boolean }) {
  const chat = useTestChat(workspaceId, hasReranker);
  const [viewing, setViewing] = useState<ViewerTarget | null>(null);
  const [inspecting, setInspecting] = useState<AnswerView | null>(null);
  const starters = draft.suggestions.map((s) => s.trim()).filter(Boolean);
  const ask = (question: string) => void chat.send(draft, question);

  return (
    <section aria-label="Test chat" className="flex h-[calc(100dvh-11rem)] min-h-[28rem] flex-col rounded-xl border border-border bg-surface-2">
      <header className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <FlaskConical aria-hidden className="size-4 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Test chat</h2>
          <p className="text-xs text-muted">Uses the form as it is now. Nothing is saved.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={chat.clear} disabled={chat.turns.length === 0}>
          <Eraser aria-hidden className="size-4" /> Clear
        </Button>
      </header>
      <div role="log" aria-label="Test conversation" className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 py-4">
        {chat.turns.length === 0 ? (
          <div className="m-auto flex max-w-sm flex-col items-center gap-3 text-center">
            <span aria-hidden className="orb size-12" />
            <p className="text-sm text-muted">Ask something to see how it answers.</p>
            <div className="flex flex-wrap justify-center gap-2">
              {starters.map((q) => (
                <button key={q} type="button" disabled={invalid} onClick={() => ask(q)} className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-1.5 text-left text-sm hover:bg-primary-soft">
                  <Sparkles aria-hidden className="size-3.5 text-primary" /> {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          chat.turns.map(({ id, turn }) => (
            <div key={id} className="flex flex-col gap-3">
              <UserMessage text={turn.question} />
              <AssistantMessage view={fromTurn(turn)} workspaceId={workspaceId} conversationId={null} onOpenSource={setViewing} onInspect={setInspecting} live />
            </div>
          ))
        )}
      </div>
      <div className="border-t border-border p-3">
        <Composer busy={chat.busy} onSend={ask} onStop={chat.stop} scopes={[]} hideControls disabled={invalid} />
      </div>
      <DocumentViewer workspaceId={workspaceId} target={viewing} onClose={() => setViewing(null)} />
      <RetrievalInspector workspaceId={workspaceId} conversationId={null} view={inspecting} onClose={() => setInspecting(null)} />
    </section>
  );
}
