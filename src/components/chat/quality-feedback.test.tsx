import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { json, mockApi, problem, renderWithQuery, WS } from "@/test/api-mock";
import { FeedbackControls } from "./feedback";
import { QualityChips } from "./quality-chips";

const FB = `POST /v1/workspaces/:ws/conversations/c1/messages/m1/feedback`;

const view = {
  confidence: { score: 0.82, level: "high", reasons: ["Three passages agree."] },
  grounding: { score: 0.66, uncited: ["One."], invalid: [], weak: [] },
  usage: { latency_ms: { total: 1800 }, prompt_tokens: 100, completion_tokens: 20, cost: { known: true, total: 0.0012 } },
  abstained: false,
  refused: false,
  clientMs: { firstToken: null, total: null },
};

describe("QualityChips", () => {
  it("shows the four chips with readable values", () => {
    render(<TooltipProvider><QualityChips view={view} /></TooltipProvider>);
    const list = screen.getByRole("list", { name: "Answer quality" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toContain("High · 82%");
    expect(items[1]).toContain("66% grounded");
    expect(items[2]).toContain("1.8 s");
    expect(items[3]).toContain("$0.0012");
  });

  it("gives screen readers the meaning, not just the colour", () => {
    render(<TooltipProvider><QualityChips view={view} /></TooltipProvider>);
    expect(screen.getByText(/Confidence:/)).toBeInTheDocument();
    expect(screen.getByText(/1 sentence has no citation/)).toBeInTheDocument();
  });

  it("shows nothing for a refusal", () => {
    const { container } = render(<TooltipProvider><QualityChips view={{ ...view, refused: true }} /></TooltipProvider>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FeedbackControls", () => {
  const props = { workspaceId: WS, conversationId: "c1", messageId: "m1", sources: [{ title: "billing" }, { title: "billing" }, { title: "plans" }] };

  it("sends a thumbs-up, and takes it back when clicked again", async () => {
    const mock = mockApi({ [FB]: () => json({ value: 1 }) });
    const { rerender, client } = renderWithQuery(<FeedbackControls {...props} value={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Good answer" }));
    await waitFor(() => expect(mock.called("POST", `/v1/workspaces/${WS}/conversations/c1/messages/m1/feedback`)).toHaveLength(1));
    expect(mock.calls[0]!.body).toEqual({ value: 1 });
    rerender(<QueryClientProvider client={client}><FeedbackControls {...props} value={1} /></QueryClientProvider>);
    expect(screen.getByRole("button", { name: "Good answer" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Good answer" }));
    await waitFor(() => expect(mock.calls).toHaveLength(2));
    expect(mock.calls[1]!.body).toEqual({ value: 0 });
  });

  it("only flags an answer when the reader is unsure", async () => {
    const mock = mockApi({ [FB]: () => json({ value: -1 }), "GET /v1/workspaces/:ws/eval/sets": () => json([]) });
    renderWithQuery(<FeedbackControls {...props} value={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Report" }));
    const dialog = await screen.findByRole("dialog", { name: "Report a bad answer" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Send report" }));
    await waitFor(() => expect(mock.called("POST", `/v1/workspaces/${WS}/conversations/c1/messages/m1/feedback`)).toHaveLength(1));
    expect(mock.calls.find((c) => c.method === "POST")!.body).toEqual({ value: -1 });
    expect(mock.called("POST", /promote/)).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("turns a wrong answer into a test question, creating a set when there is none", async () => {
    const mock = mockApi({
      [FB]: () => json({ value: -1 }),
      "GET /v1/workspaces/:ws/eval/sets": () => json([]),
      "POST /v1/workspaces/:ws/eval/sets": () => json({ id: "set1", name: "Reported answers" }, 201),
      "POST /v1/workspaces/:ws/eval/sets/set1/promote": () => json({ ref: "fb-m1" }, 201),
    });
    renderWithQuery(<FeedbackControls {...props} value={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: /wrong or incomplete/i }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Add as test question" }));
    expect(await within(dialog).findByText(/which document and what phrase/i)).toBeInTheDocument(); // evidence is required
    expect(mock.called("POST", /feedback/)).toHaveLength(0);
    await userEvent.type(within(dialog).getByLabelText(/phrase the right answer rests on/i), "request a refund within 30 days");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add as test question" }));
    await waitFor(() => expect(mock.called("POST", `/v1/workspaces/${WS}/eval/sets/set1/promote`)).toHaveLength(1));
    expect(mock.called("POST", `/v1/workspaces/${WS}/eval/sets/set1/promote`)[0]!.body).toMatchObject({
      message_id: "m1", answerable: true, evidence: [{ document: "billing", contains: "request a refund within 30 days" }], tag: "reported",
    });
    expect(mock.called("POST", `/v1/workspaces/${WS}/eval/sets`)[0]!.body).toMatchObject({ name: "Reported answers" });
  });

  it("an answer that should have abstained becomes an unanswerable test with no evidence", async () => {
    const mock = mockApi({
      [FB]: () => json({ value: -1 }),
      "GET /v1/workspaces/:ws/eval/sets": () => json([{ id: "set9", name: "Golden" }]),
      "POST /v1/workspaces/:ws/eval/sets/set9/promote": () => json({ ref: "fb-m1" }, 201),
    });
    renderWithQuery(<FeedbackControls {...props} value={-1} />); // already thumbs-down: no second feedback call
    await userEvent.click(screen.getByRole("button", { name: "Report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: /should have said it does not know/i }));
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "Golden" })).toBeInTheDocument());
    await userEvent.click(within(dialog).getByRole("button", { name: "Add as test question" }));
    await waitFor(() => expect(mock.called("POST", /promote/)).toHaveLength(1));
    expect(mock.called("POST", /promote/)[0]!.body).toMatchObject({ answerable: false, evidence: [] });
    expect(mock.called("POST", /feedback/)).toHaveLength(0);
  });

  it("keeps the dialog open and says why when the engine refuses", async () => {
    mockApi({
      [FB]: () => json({ value: -1 }),
      "GET /v1/workspaces/:ws/eval/sets": () => json([{ id: "set9", name: "Golden" }]),
      "POST /v1/workspaces/:ws/eval/sets/set9/promote": () => problem(409, "That answer is already in this set"),
    });
    renderWithQuery(<FeedbackControls {...props} value={-1} />);
    await userEvent.click(screen.getByRole("button", { name: "Report" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: /should have said/i }));
    await waitFor(() => expect(within(dialog).getByRole("option", { name: "Golden" })).toBeInTheDocument());
    await userEvent.click(within(dialog).getByRole("button", { name: "Add as test question" }));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
  });
});
