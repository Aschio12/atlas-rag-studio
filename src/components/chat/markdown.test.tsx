import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CodeBlock } from "./code-block";
import { Markdown } from "./markdown";

const r = (ui: React.ReactElement) => render(<TooltipProvider>{ui}</TooltipProvider>);

describe("Markdown", () => {
  it("renders structure as real elements", () => {
    r(<Markdown text={"## Plans\n\nThe **Pro** plan costs `49` dollars.\n\n- one\n- two\n\n3. three\n4. four"} />);
    expect(screen.getByRole("heading", { level: 4, name: "Plans" })).toBeInTheDocument(); // h2 in the answer sits under the page's h1/h2
    expect(screen.getByText("Pro").tagName).toBe("STRONG");
    expect(screen.getByText("49").tagName).toBe("CODE");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getAllByRole("list")[1]).toHaveAttribute("start", "3");
  });

  it("renders a table with headers and aligned cells", () => {
    r(<Markdown text={"| Plan | Price |\n|:--|--:|\n| Free | 0 |"} />);
    expect(screen.getByRole("columnheader", { name: "Price" })).toHaveStyle({ textAlign: "right" });
    expect(within(screen.getByRole("table")).getByRole("cell", { name: "Free" })).toBeInTheDocument();
  });

  it("makes links open safely in a new tab, and never makes an unsafe one", () => {
    r(<Markdown text={"[docs](https://example.com) and [bad](javascript:alert(1))"} />);
    const link = screen.getByRole("link", { name: "docs" });
    expect(link).toHaveAttribute("href", "https://example.com");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("never turns the model's HTML into elements", () => {
    const { container } = r(<Markdown text={'<img src=x onerror="alert(1)"> <script>boom()</script>'} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("<script>boom()</script>");
  });

  it("hands citation markers to the citation renderer, or shows them plainly without one", () => {
    const { unmount } = r(<Markdown text="Takes 14 days [S1][S2]." citation={(l) => <button>{l}</button>} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["S1", "S2"]);
    unmount();
    r(<Markdown text="Takes 14 days [S1]." />);
    expect(screen.getByText(/\[S1\]/)).toBeInTheDocument();
  });

  it("holds back a half-written citation while streaming", () => {
    const { rerender } = r(<Markdown text="It takes 14 days [S" streaming />);
    expect(screen.queryByText(/\[S/)).toBeNull();
    rerender(
      <TooltipProvider>
        <Markdown text="It takes 14 days [S1]" streaming citation={(l) => <b>{l}</b>} />
      </TooltipProvider>,
    );
    expect(screen.getByText("S1")).toBeInTheDocument();
  });

  it("shows an unfinished code fence as a code block", () => {
    r(<Markdown text={"Here:\n\n```js\nconst a = 1;"} streaming />);
    expect(screen.getByText("const a = 1;").tagName).toBe("CODE");
    expect(screen.getByText("js")).toBeInTheDocument();
  });
});

describe("CodeBlock", () => {
  it("copies the code and says so", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CodeBlock lang="python" code="print(1)" />);
    expect(screen.getByText("python")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /copy/i }));
    expect(writeText).toHaveBeenCalledWith("print(1)");
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });

  it("says when the browser refuses", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    render(<CodeBlock lang="" code="x" />);
    expect(screen.getByText("text")).toBeInTheDocument(); // no language: called text
    await userEvent.click(screen.getByRole("button", { name: /copy/i }));
    expect(await screen.findByText("Couldn't copy")).toBeInTheDocument();
  });
});
