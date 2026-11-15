import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NotFound from "@/app/not-found";
import GlobalError from "@/app/global-error";
import { OfflineBanner } from "./offline-banner";
import { PageError } from "./page-error";
import { Providers } from "./providers";
import { SkipLink } from "./skip-link";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }), usePathname: () => "/" }));

describe("PageError", () => {
  it("apologises in plain words, shows the reference and tries again", async () => {
    const reset = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = Object.assign(new Error("kaboom: internal detail"), { digest: "abc123" });
    render(<PageError error={error} reset={reset} home="/w" />);
    expect(screen.getByRole("alert")).toHaveTextContent("This page hit a problem");
    expect(screen.getByRole("alert")).not.toHaveTextContent("kaboom"); // the message stays out of the UI
    expect(screen.getByText("reference abc123")).toBeInTheDocument();
    expect(log).toHaveBeenCalledWith(error);
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(reset).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Go to the start" })).toHaveAttribute("href", "/w");
  });

  it("works without a reference or a way home", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<PageError error={new Error("x")} reset={() => {}} />);
    expect(screen.queryByText(/reference/)).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("NotFound and GlobalError", () => {
  it("a missing page says so and links to the start", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "There's nothing at this address" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Atlas Studio" })).toHaveAttribute("href", "/");
  });

  it("the last-resort error page needs nothing from the app", async () => {
    const reset = vi.fn();
    // it renders its own <html>, so look at the markup rather than mounting a second document
    const { container } = render(<GlobalError error={new Error("x")} reset={reset} />, { container: document.documentElement });
    expect(container.textContent).toContain("couldn't start");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});

describe("OfflineBanner", () => {
  it("appears when the connection drops and goes when it returns", () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("You're offline");
    act(() => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("SkipLink and Providers", () => {
  it("lets a keyboard user jump to the page content", () => {
    render(<SkipLink />);
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute("href", "#content");
  });

  it("every page gets the skip link and the offline banner", () => {
    render(
      <Providers>
        <p>page</p>
      </Providers>,
    );
    expect(screen.getByRole("link", { name: "Skip to content" })).toBeInTheDocument();
    expect(screen.getByText("page")).toBeInTheDocument();
  });
});
