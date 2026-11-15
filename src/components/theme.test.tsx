import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { THEME_KEY, THEME_SCRIPT, isChoice, readChoice, resolve } from "@/lib/theme";
import { ThemeProvider, useTheme } from "./theme-provider";
import { ThemeToggle } from "./theme-toggle";

function mockSystem(dark: boolean) {
  const listeners = new Set<() => void>();
  let matches = dark;
  window.matchMedia = vi.fn((query: string) => ({
    get matches() {
      return matches;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
  return (next: boolean) => {
    matches = next;
    listeners.forEach((fn) => fn());
  };
}

function Probe() {
  const { choice, theme } = useTheme();
  return <p data-testid="probe">{`${choice}/${theme}`}</p>;
}

describe("theme logic", () => {
  it("only accepts the three known choices", () => {
    expect(["light", "dark", "system"].every(isChoice)).toBe(true);
    expect([null, "blue", 3].some(isChoice)).toBe(false);
  });

  it("falls back to the system setting when nothing valid is stored", () => {
    mockSystem(true);
    expect(readChoice()).toBe("system");
    window.localStorage.setItem(THEME_KEY, "nonsense");
    expect(readChoice()).toBe("system");
    expect(resolve("system")).toBe("dark");
    expect(resolve("light")).toBe("light");
  });

  it("survives blocked storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readChoice()).toBe("system");
  });

  it("the head script sets the saved theme, else the system one, before paint", () => {
    mockSystem(true);
    (0, eval)(THEME_SCRIPT);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    window.localStorage.setItem(THEME_KEY, "light");
    (0, eval)(THEME_SCRIPT);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });
});

describe("ThemeProvider and toggle", () => {
  it("starts from the saved choice", async () => {
    mockSystem(false);
    window.localStorage.setItem(THEME_KEY, "dark");
    await act(async () => {
      render(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      );
    });
    expect(screen.getByTestId("probe")).toHaveTextContent("dark/dark");
  });

  it("switches the theme, applies it to the page and remembers it", async () => {
    mockSystem(false);
    const user = userEvent.setup();
    await act(async () => {
      render(
        <ThemeProvider>
          <ThemeToggle />
          <Probe />
        </ThemeProvider>,
      );
    });
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(screen.getByTestId("probe")).toHaveTextContent("dark/dark");
    await user.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("follows the operating system while on System", async () => {
    const setSystemDark = mockSystem(false);
    await act(async () => {
      render(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      );
    });
    expect(screen.getByTestId("probe")).toHaveTextContent("system/light");
    act(() => setSystemDark(true));
    expect(screen.getByTestId("probe")).toHaveTextContent("system/dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("does not follow the system once a theme is chosen", async () => {
    const setSystemDark = mockSystem(false);
    const user = userEvent.setup();
    await act(async () => {
      render(
        <ThemeProvider>
          <ThemeToggle />
          <Probe />
        </ThemeProvider>,
      );
    });
    await user.click(screen.getByRole("radio", { name: "Light" }));
    act(() => setSystemDark(true));
    expect(screen.getByTestId("probe")).toHaveTextContent("light/light");
  });

  it("useTheme needs a provider", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow(/ThemeProvider/);
    quiet.mockRestore();
  });
});
