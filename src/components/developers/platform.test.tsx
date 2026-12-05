import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { UsagePage } from "@/components/usage/usage-page";
import { TooltipProvider } from "@/components/ui/tooltip";
import { iso, json, mockApi, renderWithQuery, workspace, WS } from "@/test/api-mock";
import { DevelopersPage } from "./developers-page";
import { originsOf, snippet } from "./widget-sites";

const day = (n: number, question: number) => ({ day: `2026-12-0${n}`, question, search: 0, upload: 0 });
const usage = { documents: 8, storage_bytes: 2048, today: day(2, 10), daily: [day(1, 4), day(2, 10)], limits: { rate_per_minute: 120, documents: 10, storage_mb: 0, questions_per_day: 10 } };
const job = { id: "j1", document_id: "d1", document_title: "broken.pdf", state: "failed", progress: 10, attempts: 3, error: "could not read the file", created_at: iso(-1000), started_at: null, finished_at: null };

const base = { "GET /v1/workspaces": () => ({ items: [workspace()], total: 1 }) };

describe("usage page", () => {
  it("shows limits in words, every number in a table and the failed jobs", async () => {
    const api = mockApi({
      ...base,
      "GET /v1/workspaces/:ws/usage": () => usage,
      "GET /v1/workspaces/:ws/dead-letter": () => ({ items: [job], total: 1 }),
      "POST /v1/workspaces/:ws/dead-letter/retry": () => json({ retried: 1 }),
    });
    renderWithQuery(<TooltipProvider><UsagePage workspaceId={WS} /></TooltipProvider>);
    expect(await screen.findByRole("meter", { name: "Documents" })).toHaveAttribute("aria-valuetext", "8 of 10");
    expect(screen.getByText("Close to the limit")).toBeInTheDocument();
    expect(screen.getByText("Limit reached")).toBeInTheDocument();
    expect(screen.getByText("No limit set")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 Dec: 4 questions" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveTextContent("2 Dec");
    expect(await screen.findByText("could not read the file")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry all" }));
    await waitFor(() => expect(api.called("POST", /dead-letter\/retry$/)).toHaveLength(1));
  });
});

describe("developers page", () => {
  const site = { id: "s1", name: "Shop", agent_id: "a1", key: "pk_abc", allowed_origins: ["https://shop.example"], enabled: true, created_at: iso() };
  const agent = (id: string, collections: string[]) => ({ id, name: id, description: "", persona: "", template: null, created_at: iso(), updated_at: iso(), config: { collection_ids: collections } });

  it("shows a new key once with the command to use it, and the snippet for each website", async () => {
    mockApi({
      ...base,
      "GET /v1/workspaces/:ws/api-keys": () => [],
      "POST /v1/workspaces/:ws/api-keys": () => json({ id: "k1", name: "laptop", prefix: "atlas_sk_ab", key: "atlas_sk_SECRET", last_used_at: null, created_at: iso() }, 201),
      "GET /v1/workspaces/:ws/widget-sites": () => [site],
      "GET /v1/workspaces/:ws/agents": () => [agent("a1", ["c1"])],
    });
    renderWithQuery(<DevelopersPage workspaceId={WS} />);
    expect(await screen.findByText(snippet("pk_abc"))).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name of the new key"), "laptop{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Your new key" });
    expect(within(dialog).getAllByText(/atlas_sk_SECRET/).length).toBeGreaterThan(1);
  });

  it("will not offer an agent that can read everything, and is closed to members", async () => {
    mockApi({ ...base, "GET /v1/workspaces/:ws/api-keys": () => [], "GET /v1/workspaces/:ws/widget-sites": () => [], "GET /v1/workspaces/:ws/agents": () => [agent("open", [])] });
    const { unmount } = renderWithQuery(<DevelopersPage workspaceId={WS} />);
    expect(await screen.findByText(/First make an agent/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a website" })).toBeDisabled();
    unmount();
    mockApi({ "GET /v1/workspaces": () => ({ items: [workspace({ role: "member" })], total: 1 }) });
    renderWithQuery(<DevelopersPage workspaceId={WS} />);
    expect(await screen.findByText("For admins")).toBeInTheDocument();
  });

  it("reads origins typed on lines or with commas", () => {
    expect(originsOf(" https://a.example,\nhttps://b.example \n")).toEqual(["https://a.example", "https://b.example"]);
  });
});
