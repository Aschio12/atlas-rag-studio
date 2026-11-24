"use client";

import { ArrowUp, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import type { SendOptions } from "@/lib/use-chat";
import { cn } from "@/lib/utils";

export const MAX_QUESTION = 4000;

export type Scope = { id: string; name: string };

/**
 * Where a question is typed (Phase 8.1). Enter sends, Shift+Enter adds a line, and while an answer
 * is being written the send button becomes a stop button. The mode and the project are chosen
 * here too: "Auto" lets the engine decide whether an answer needs the agent.
 */
export function Composer({
  busy,
  onSend,
  onStop,
  scopes,
  disabled,
  initial,
}: {
  busy: boolean;
  onSend: (content: string, options: SendOptions) => void;
  onStop: () => void;
  scopes: Scope[];
  disabled?: boolean;
  /** Text to put in the box (a suggestion the reader chose); changing it replaces what is typed. */
  initial?: { text: string; key: number } | null;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [strategy, setStrategy] = useState<NonNullable<SendOptions["strategy"]>>("auto");
  const [scope, setScope] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  const [seen, setSeen] = useState<number | null>(null);

  // a chosen suggestion fills the box once (setting state during render is React's way to follow a prop)
  if (initial && initial.key !== seen) {
    setSeen(initial.key);
    setText(initial.text);
  }

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [text]);

  const trimmed = text.trim();
  const tooLong = text.length > MAX_QUESTION;
  const canSend = !!trimmed && !tooLong && !busy && !disabled;

  function submit() {
    if (!canSend) return;
    onSend(trimmed, { strategy, collectionIds: scope ? [scope] : undefined });
    setText("");
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rounded-xl border border-border-strong bg-surface p-2 shadow-card focus-within:border-primary"
    >
      <label htmlFor={id} className="sr-only">Ask a question</label>
      <textarea
        id={id}
        ref={area}
        value={text}
        rows={1}
        placeholder="Ask a question about your documents…"
        aria-invalid={tooLong || undefined}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        className="max-h-[220px] w-full resize-none bg-transparent px-2 py-1.5 text-[15px] outline-none placeholder:text-faint"
      />
      <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
        <Select aria-label="Mode" value={strategy} onChange={(e) => setStrategy(e.target.value as typeof strategy)} className="h-8 w-auto py-0 text-xs">
          <option value="auto">Auto</option>
          <option value="simple">Simple</option>
          <option value="agent">Agent</option>
        </Select>
        {scopes.length > 1 ? (
          <Select aria-label="Project" value={scope} onChange={(e) => setScope(e.target.value)} className="h-8 w-auto max-w-48 py-0 text-xs">
            <option value="">All projects</option>
            {scopes.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Select>
        ) : null}
        <span className={cn("ml-auto text-xs", tooLong ? "font-medium text-danger" : text.length > MAX_QUESTION * 0.9 ? "text-warning" : "sr-only")} role={tooLong ? "alert" : undefined}>
          {text.length.toLocaleString("en-US")} / {MAX_QUESTION.toLocaleString("en-US")}
        </span>
        {busy ? (
          <Button type="button" variant="secondary" size="icon-sm" aria-label="Stop" onClick={onStop} className="ml-auto">
            <Square aria-hidden className="size-3.5 fill-current" />
          </Button>
        ) : (
          <Button type="submit" variant="primary" size="icon-sm" aria-label="Send" disabled={!canSend} className={cn(!(text.length > MAX_QUESTION * 0.9) && "ml-auto")}>
            <ArrowUp aria-hidden className="size-4" />
          </Button>
        )}
      </div>
    </form>
  );
}
