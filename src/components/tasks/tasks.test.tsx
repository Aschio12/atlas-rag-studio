import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { job, json, mockApi, problem, renderWithQuery, run, WS } from "@/test/api-mock";
import { CalendarPage } from "./calendar-page";
import { TasksPage } from "./tasks-page";

const evalRun = (over: Record<string, unknown> = {}) => ({
  id: "e1", suite: "kestrel", config_name: "hybrid", status: "completed", progress: 100, metrics: {}, error: null,
  created_at: "2026-11-15T08:00:00", finished_at: "2026-11-15T08:02:00", ...over,
});

function routes(over: Record<string, () => unknown> = {}) {
  return {
    "GET /v1/workspaces/:ws/jobs": () => ({
      items: [
        job({ id: "j-ok", document_title: "handbook.md", state: "done", finished_at: "2026-11-15T10:00:00" }),
        job({ id: "j-bad", document_title: "scan.pdf", state: "failed", error: "no text found", finished_at: "2026-11-15T09:00:00" }),
        job({ id: "j-run", document_title: "big.docx", state: "embedding", progress: 40, finished_at: null, created_at: "2026-11-15T11:00:00" }),
      ],
      total: 3,
    }),
    "GET /v1/workspaces/:ws/runs": () => ({ items: [run({ id: "r-live", status: "running", progress: 20, finished_at: null, created_at: "2026-11-15T11:30:00" })], total: 1 }),
    "GET /v1/workspaces/:ws/eval/runs": () => [evalRun()],
    ...over,
  };
}

describe("TasksPage", () => {
  it("lists documents, runs and evaluations, newest first, with counts on the filters", async () => {
    mockApi(routes());
    renderWithQuery(<TasksPage workspaceId={WS} />);
    expect(await screen.findByText("Processing big.docx")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All (5)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "In progress (2)" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Failed (1)" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent(/Agent: Compare/); // 11:30 is the latest
  });

  it("filters to what is in progress or has failed", async () => {
    mockApi(routes());
    renderWithQuery(<TasksPage workspaceId={WS} />);
    await screen.findByText("Processing big.docx");
    await userEvent.click(screen.getByRole("tab", { name: /Failed/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("scan.pdf could not be processed")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /In progress/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByRole("progressbar", { name: /Progress of Processing big.docx/ })).toHaveAttribute("aria-valuenow", "40");
  });

  it("retries a failed document", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/jobs/:id/retry": () => json({}) }));
    renderWithQuery(<TasksPage workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: /Retry: scan.pdf/ }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/jobs/j-bad/retry`)).toHaveLength(1));
  });

  it("cancels a run that is still going, and only such runs", async () => {
    const api = mockApi(routes({ "POST /v1/workspaces/:ws/runs/:id/cancel": () => json({}) }));
    renderWithQuery(<TasksPage workspaceId={WS} />);
    await userEvent.click(await screen.findByRole("button", { name: /Cancel: Agent/ }));
    await waitFor(() => expect(api.called("POST", `/v1/workspaces/${WS}/runs/r-live/cancel`)).toHaveLength(1));
    expect(screen.getAllByRole("button", { name: /^Cancel:/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Retry:/ })).toHaveLength(1);
  });

  it("says when there is nothing to show", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/jobs": () => ({ items: [], total: 0 }), "GET /v1/workspaces/:ws/runs": () => ({ items: [], total: 0 }), "GET /v1/workspaces/:ws/eval/runs": () => [] }));
    renderWithQuery(<TasksPage workspaceId={WS} />);
    expect(await screen.findByText("No tasks yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /Failed/ }));
    expect(screen.getByText("Nothing has failed")).toBeInTheDocument();
  });

  it("explains a total failure, and a partial one without hiding what did load", async () => {
    mockApi(routes({ "GET /v1/workspaces/:ws/jobs": () => problem(500, "x") as never, "GET /v1/workspaces/:ws/runs": () => problem(500, "y") as never }));
    const { unmount } = renderWithQuery(<TasksPage workspaceId={WS} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't load tasks");
    unmount();
    mockApi(routes({ "GET /v1/workspaces/:ws/jobs": () => problem(500, "x") as never }));
    renderWithQuery(<TasksPage workspaceId={WS} />);
    expect(await screen.findByText(/Agent: Compare/)).toBeInTheDocument();
    expect(await screen.findByText(/Part of this list couldn't be loaded/)).toBeInTheDocument();
  });

  it("refreshes on request", async () => {
    const api = mockApi(routes());
    renderWithQuery(<TasksPage workspaceId={WS} />);
    await screen.findByText("Processing big.docx");
    await userEvent.click(screen.getByRole("button", { name: "Refresh tasks" }));
    await waitFor(() => expect(api.called("GET", `/v1/workspaces/${WS}/runs`).length).toBeGreaterThan(1));
  });
});

describe("CalendarPage", () => {
  const today = new Date(2026, 10, 15, 12);
  const at = (day: number, hour: number) => new Date(2026, 10, day, hour).toISOString();
  const calRoutes = () =>
    routes({
      "GET /v1/workspaces/:ws/automations": () => [],
      "GET /v1/workspaces/:ws/jobs": () => ({
        items: [
          job({ id: "a", document_title: "a.md", state: "done", finished_at: at(15, 9) }),
          job({ id: "b", document_title: "b.md", state: "done", finished_at: at(15, 10) }),
          job({ id: "c", document_title: "c.md", state: "done", finished_at: at(3, 10) }),
        ],
        total: 3,
      }),
      "GET /v1/workspaces/:ws/runs": () => ({ items: [], total: 0 }),
      "GET /v1/workspaces/:ws/eval/runs": () => [],
    });

  it("shows the month with each day's activity count, and today marked", async () => {
    mockApi(calRoutes());
    renderWithQuery(<CalendarPage workspaceId={WS} today={today} />);
    expect(await screen.findByRole("heading", { name: "November 2026" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "15 November, 2 events" })).toHaveAttribute("aria-current", "date");
    expect(screen.getByRole("button", { name: "3 November, 1 event" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "20 November, no activity" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });

  it("lists the day you pick, starting with today", async () => {
    mockApi(calRoutes());
    renderWithQuery(<CalendarPage workspaceId={WS} today={today} />);
    const section = (await screen.findByRole("heading", { name: "2026-11-15" })).closest("section")!;
    expect(within(section).getAllByRole("listitem")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "3 November, 1 event" }));
    expect(within(section).getByText("c.md is ready")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "20 November, no activity" }));
    expect(within(section).getByText("Nothing happened on this day.")).toBeInTheDocument();
  });

  it("moves between months and back to today", async () => {
    mockApi(calRoutes());
    renderWithQuery(<CalendarPage workspaceId={WS} today={today} />);
    await screen.findByRole("heading", { name: "November 2026" });
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("heading", { name: "December 2026" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("heading", { name: "January 2027" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(screen.getByRole("heading", { name: "November 2026" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByRole("heading", { name: "October 2026" })).toBeInTheDocument();
  });

  it("says what is scheduled next, and explains a failure", async () => {
    mockApi(calRoutes());
    const { unmount } = renderWithQuery(<CalendarPage workspaceId={WS} today={today} />);
    expect(await screen.findByRole("heading", { name: "Coming up" })).toBeInTheDocument();
    expect(await screen.findByText(/Nothing is scheduled/)).toBeInTheDocument();
    unmount();
    mockApi(routes({ "GET /v1/workspaces/:ws/jobs": () => problem(500, "x") as never, "GET /v1/workspaces/:ws/runs": () => problem(500, "y") as never }));
    renderWithQuery(<CalendarPage workspaceId={WS} today={today} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't load the calendar");
  });
});
