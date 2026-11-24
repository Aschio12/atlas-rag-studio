"use client";

import { Flag, ThumbsDown, ThumbsUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/toaster";
import { describe } from "@/lib/api/errors";
import { useCreateEvalSet, useEvalSets, useMessageFeedback, usePromoteAnswer } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";

type Value = -1 | 0 | 1;

/**
 * Thumbs up and down, and "report a bad answer" (Phase 8.7). A thumbs-down lands in the review
 * queue (`/eval/feedback`); reporting also says what was wrong, and can turn the question into a
 * test for the evaluation set.
 */
export function FeedbackControls({
  workspaceId,
  conversationId,
  messageId,
  value,
  sources,
}: {
  workspaceId: string;
  conversationId: string;
  messageId: string;
  value: Value | null;
  sources: { title: string }[];
}) {
  const feedback = useMessageFeedback(workspaceId, conversationId);
  const [reporting, setReporting] = useState(false);

  function set(next: Value) {
    // clicking the one that is already chosen takes it back
    feedback.mutate(
      { messageId, value: value === next ? 0 : next },
      { onError: (e) => toast.error("Could not save your feedback", { description: describe(e).message }) },
    );
  }

  return (
    <div className="flex items-center gap-1" role="group" aria-label="Rate this answer">
      <Button variant="ghost" size="icon-sm" aria-label="Good answer" aria-pressed={value === 1} disabled={feedback.isPending} onClick={() => set(1)} className={cn(value === 1 && "bg-success-soft text-success hover:bg-success-soft")}>
        <ThumbsUp aria-hidden className="size-4" />
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Bad answer" aria-pressed={value === -1} disabled={feedback.isPending} onClick={() => set(-1)} className={cn(value === -1 && "bg-danger-soft text-danger hover:bg-danger-soft")}>
        <ThumbsDown aria-hidden className="size-4" />
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setReporting(true)} className="gap-1.5 text-muted">
        <Flag aria-hidden className="size-3.5" /> Report
      </Button>
      {reporting ? (
        <ReportDialog workspaceId={workspaceId} conversationId={conversationId} messageId={messageId} alreadyDown={value === -1} sources={sources} onClose={() => setReporting(false)} />
      ) : null}
    </div>
  );
}

type Problem = "wrong" | "should-abstain" | "unsure";

export function ReportDialog({
  workspaceId,
  conversationId,
  messageId,
  alreadyDown,
  sources,
  onClose,
}: {
  workspaceId: string;
  conversationId: string;
  messageId: string;
  alreadyDown: boolean;
  sources: { title: string }[];
  onClose: () => void;
}) {
  const feedback = useMessageFeedback(workspaceId, conversationId);
  const sets = useEvalSets(workspaceId);
  const createSet = useCreateEvalSet(workspaceId);
  const promote = usePromoteAnswer(workspaceId);
  const titles = useMemo(() => [...new Set(sources.map((s) => s.title))], [sources]);
  const [problem, setProblem] = useState<Problem>("unsure");
  const [setId, setSetId] = useState("");
  const [document, setDocument] = useState(titles[0] ?? "");
  const [phrase, setPhrase] = useState("");
  const [reference, setReference] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const needsEvidence = problem === "wrong";
  const phraseError = tried && needsEvidence && (!phrase.trim() || !document.trim()) ? "Say which document and what phrase the right answer rests on." : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    if (needsEvidence && (!phrase.trim() || !document.trim())) return;
    setBusy(true);
    try {
      if (!alreadyDown) await feedback.mutateAsync({ messageId, value: -1 });
      if (problem === "unsure") {
        toast.success("Reported", { description: "It is in your review queue." });
      } else {
        let target = setId || sets.data?.[0]?.id;
        if (!target) target = (await createSet.mutateAsync({ name: "Reported answers", description: "Answers reported from the chat." })).id;
        await promote.mutateAsync({
          setId: target,
          messageId,
          answerable: problem === "wrong",
          evidence: problem === "wrong" ? [{ document: document.trim(), contains: phrase.trim() }] : [],
          reference: reference.trim(),
        });
        toast.success("Added as a test question", { description: "It starts unreviewed, so it does not count until someone checks it." });
      }
      onClose();
    } catch (error) {
      toast.error("Could not send the report", { description: describe(error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Report a bad answer" description="It goes into your review queue. Say what was wrong and it can become a test question too.">
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">What was wrong?</legend>
            {(
              [
                ["unsure", "Just flag it", "I will say more later."],
                ["wrong", "It is wrong or incomplete", "The documents have the right answer."],
                ["should-abstain", "It should have said it does not know", "The documents cannot answer this."],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm", problem === key ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-2")}>
                <input type="radio" name="problem" value={key} checked={problem === key} onChange={() => setProblem(key)} className="mt-1 accent-[var(--primary)]" />
                <span>
                  <span className="block font-medium">{label}</span>
                  <span className="block text-muted">{hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {problem !== "unsure" ? (
            <>
              <Field label="Test set" hint={sets.data?.length ? undefined : "There is none yet, so “Reported answers” will be created."}>
                <Select value={setId} onChange={(e) => setSetId(e.target.value)} disabled={!sets.data?.length}>
                  {sets.data?.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                  {!sets.data?.length ? <option value="">New set</option> : null}
                </Select>
              </Field>
              {problem === "wrong" ? (
                <>
                  <Field label="Document with the right answer" error={tried && !document.trim() ? "Choose a document." : null}>
                    {titles.length > 0 ? (
                      <Select value={document} onChange={(e) => setDocument(e.target.value)}>
                        {titles.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </Select>
                    ) : (
                      <Input value={document} onChange={(e) => setDocument(e.target.value)} placeholder="refunds" />
                    )}
                  </Field>
                  <Field label="A phrase the right answer rests on" error={phraseError} hint="Copy it exactly from the document.">
                    <Input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="request a refund within 30 days" />
                  </Field>
                  <Field label="What it should have said (optional)">
                    <Textarea rows={2} value={reference} onChange={(e) => setReference(e.target.value)} />
                  </Field>
                </>
              ) : null}
            </>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>{problem === "unsure" ? "Send report" : "Add as test question"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
