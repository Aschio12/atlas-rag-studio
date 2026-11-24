import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AgentTimeline } from "./agent-timeline";

const STEPS = [
  { seq: 1, kind: "plan", summary: "Planned 2 steps", latency_ms: 120, tokens: { prompt: 100, completion: 20 }, data: { route: "multi_hop" } },
  { seq: 2, kind: "search", summary: "Searched for refunds", tool: "search_collection", input: { question: "refund window" }, latency_ms: 1500, result_size: 4, tokens: { prompt: 150, completion: 30 } },
];

describe("AgentTimeline", () => {
  it("lists the steps in order with totals", () => {
    render(<AgentTimeline steps={[...STEPS].reverse()} />);
    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Plan");
    expect(items[1]).toHaveTextContent("Search");
    expect(items[1]).toHaveTextContent("search_collection");
    expect(items[1]).toHaveTextContent("1.5 s");
    const region = screen.getByRole("region", { name: "Agent steps" });
    expect(region).toHaveTextContent("2 steps");
    expect(region).toHaveTextContent("180 tokens");
    expect(region).toHaveTextContent("1 tool call");
  });

  it("opens a step to show what went in and came out, one at a time", async () => {
    render(<AgentTimeline steps={STEPS} />);
    const [planBtn, searchBtn] = screen.getAllByRole("button");
    expect(planBtn).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(searchBtn!);
    expect(searchBtn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("refund window")).toBeInTheDocument();
    expect(screen.getByText("50 in · 10 out")).toBeInTheDocument();
    await userEvent.click(planBtn!);
    expect(screen.queryByText("refund window")).toBeNull();
    expect(screen.getByText("multi_hop")).toBeInTheDocument();
    await userEvent.click(planBtn!);
    expect(screen.queryByText("multi_hop")).toBeNull();
  });

  it("shows that work is still going while the stream is open", () => {
    render(<AgentTimeline steps={STEPS.slice(0, 1)} running />);
    expect(screen.getByRole("status")).toHaveTextContent("Working…");
  });

  it("shows nothing with no steps and nothing running", () => {
    const { container } = render(<AgentTimeline steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says so when a step recorded no details", async () => {
    render(<AgentTimeline steps={[{ seq: 1, kind: "skip", summary: "Skipped" }]} />);
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getByText("No further details were recorded.")).toBeInTheDocument();
  });
});
