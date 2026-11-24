import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CitationChip } from "./citation-chip";
import { DocumentViewer } from "./document-viewer";
import { json, mockApi, renderWithQuery, problem, WS } from "@/test/api-mock";
import type { ViewerTarget } from "@/lib/answer-view";

const TEXT = "Billing basics.\nRefunds are issued within 14 days of the charge. Metered usage is not refundable.\nShipping takes two days.";
const START = TEXT.indexOf("Refunds");
const PASSAGE = "Refunds are issued within 14 days of the charge.";

const TARGET: ViewerTarget = {
  label: "S1", collectionId: "col1", documentId: "doc1", title: "Billing policy", page: 2, headingPath: ["Billing", "Refunds"],
  charStart: START, charEnd: START + 80, passages: [{ char_start: START, char_end: START + PASSAGE.length }], snippet: PASSAGE,
};

const PARSED = { title: "Billing policy", text: TEXT, characters: TEXT.length, pages: [{ page: 1, char_start: 0, char_end: 16 }, { page: 2, char_start: 16, char_end: TEXT.length }], headings: [{ level: 1, text: "Billing basics.", char_start: 0, page: 1 }], metadata: {}, warnings: [] };

const wrap = (ui: React.ReactElement) => renderWithQuery(<TooltipProvider>{ui}</TooltipProvider>);

describe("DocumentViewer", () => {
  it("opens the document at the cited place, with the passage highlighted", async () => {
    mockApi({ [`GET /v1/workspaces/:ws/collections/col1/documents/doc1/parsed`]: () => json(PARSED) });
    wrap(<DocumentViewer workspaceId={WS} target={TARGET} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: /billing policy/i });
    expect(within(dialog).getByText("Page 2 · Billing › Refunds")).toBeInTheDocument();
    const passage = await within(dialog).findByText(PASSAGE);
    expect(passage.tagName).toBe("MARK");
    expect(passage).toHaveAttribute("data-kind", "passage");
    expect(within(dialog).getAllByText(/Page \d/).length).toBeGreaterThan(0); // page markers
    expect(within(dialog).getByText("S1")).toBeInTheDocument();
  });

  it("tells the reader when the cited place is not in the text on file", async () => {
    mockApi({ [`GET /v1/workspaces/:ws/collections/col1/documents/doc1/parsed`]: () => json({ ...PARSED, text: "Something else entirely." }) });
    wrap(<DocumentViewer workspaceId={WS} target={{ ...TARGET, charStart: 5000, charEnd: 5100, passages: [] }} onClose={() => {}} />);
    expect(await screen.findByText(/cited place is not in the text on file/i)).toBeInTheDocument();
  });

  it("explains a failure and can try again", async () => {
    let calls = 0;
    mockApi({
      [`GET /v1/workspaces/:ws/collections/col1/documents/doc1/parsed`]: () => (++calls === 1 ? problem(404, "This document has not been parsed yet") : json(PARSED)),
    });
    wrap(<DocumentViewer workspaceId={WS} target={TARGET} onClose={() => {}} />);
    expect(await screen.findByText("This document has not been parsed yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /try again|retry/i }));
    expect(await screen.findByText(PASSAGE)).toBeInTheDocument();
  });

  it("closes from the close button", async () => {
    mockApi({ [`GET /v1/workspaces/:ws/collections/col1/documents/doc1/parsed`]: () => json(PARSED) });
    const onClose = vi.fn();
    wrap(<DocumentViewer workspaceId={WS} target={TARGET} onClose={onClose} />);
    await userEvent.click(await screen.findByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing without a target", () => {
    wrap(<DocumentViewer workspaceId={WS} target={null} onClose={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("CitationChip", () => {
  const citation = { label: "S1", document_id: "doc1", collection_id: "col1", title: "Billing policy", page: 2, heading_path: ["Refunds"], char_start: START, char_end: START + 80, passages: [] };

  it("shows the number, opens the document on click, and previews on focus", async () => {
    const onOpen = vi.fn();
    wrap(<CitationChip label="S1" view={{ citations: [citation], sources: [] }} onOpen={onOpen} />);
    const chip = screen.getByRole("button", { name: /Source 1: Billing policy, page 2/ });
    expect(chip).toHaveTextContent("1");
    chip.focus();
    expect((await screen.findAllByText("Billing policy")).length).toBeGreaterThan(0);
    await userEvent.click(chip);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ documentId: "doc1", collectionId: "col1", charStart: START }));
  });

  it("is plain text, not a button, when the source is unknown", () => {
    wrap(<CitationChip label="S4" view={{ citations: [], sources: [] }} onOpen={() => {}} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("4")).toBeInTheDocument();
  });
});
