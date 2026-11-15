import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast, luminance, tokensOf } from "./contrast";

// vitest runs from the project root; (jsdom replaces `URL`, so import.meta.url is no use here)
const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
const themes = {
  light: tokensOf(css, ":root"),
  dark: { ...tokensOf(css, ":root"), ...tokensOf(css, ':root[data-theme="dark"]') },
};

// [text, ground, minimum ratio, why]. 4.5 is WCAG AA for body text; 3 is AA for large text and
// for the parts of the interface that are not text (focus rings).
const PAIRS: [string, string, number][] = [
  ["text", "bg", 4.5],
  ["text", "surface", 4.5],
  ["text", "surface-2", 4.5],
  ["text", "surface-3", 4.5],
  ["text-muted", "bg", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "surface-3", 4.5],
  ["text-faint", "surface", 3],
  ["primary-ink", "primary", 4.5],
  ["primary-ink", "primary-hover", 4.5],
  ["primary", "surface", 4.5],
  ["primary", "bg", 4.5],
  ["primary-soft-ink", "primary-soft", 4.5],
  ["accent-ink", "accent", 4.5],
  ["accent-ink", "accent-hover", 4.5],
  ["success", "success-soft", 4.5],
  ["warning", "warning-soft", 4.5],
  ["danger", "danger-soft", 4.5],
  ["info", "info-soft", 4.5],
  ["danger", "surface", 4.5],
  ["shell-text", "shell", 4.5],
  ["shell-text", "shell-raised", 4.5],
  ["shell-text", "shell-active", 4.5],
  ["shell-muted", "shell", 4.5],
  ["shell-muted", "shell-raised", 4.5],
  ["accent", "shell", 4.5],
  ["ring", "surface", 3],
  ["ring", "bg", 3],
  ["hero-ink", "hero-from", 4.5],
  ["hero-ink", "hero-via", 4.5],
  ["hero-ink", "hero-to", 4.5],
];

describe("colour contrast", () => {
  it("computes the WCAG formula correctly", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 1); // the classic AA borderline grey
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
  });

  for (const [theme, tokens] of Object.entries(themes)) {
    describe(theme, () => {
      it.each(PAIRS)("%s on %s is at least %s:1", (fg, bg, min) => {
        const a = tokens[fg];
        const b = tokens[bg];
        expect(a, `--${fg} is defined`).toBeDefined();
        expect(b, `--${bg} is defined`).toBeDefined();
        expect(contrast(a!, b!), `${a} on ${b}`).toBeGreaterThanOrEqual(min);
      });
    });
  }

  it("defines every colour in both themes", () => {
    const dark = tokensOf(css, ':root[data-theme="dark"]');
    for (const name of ["bg", "surface", "text", "text-muted", "primary", "primary-ink", "success", "danger"]) {
      expect(dark[name], `dark --${name}`).toBeDefined();
    }
  });
});
