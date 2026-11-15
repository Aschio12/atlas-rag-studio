import { describe, expect, it } from "vitest";
import { emailError, nameError, passwordError, passwordStrength } from "./validation";
import { safeNext } from "./safe-next";

describe("emailError", () => {
  it("accepts ordinary addresses", () => {
    for (const ok of ["ada@example.com", "  ada@example.com ", "a.b+c@sub.example.org"]) expect(emailError(ok)).toBeNull();
  });
  it("asks for one when empty and explains when wrong", () => {
    expect(emailError("")).toMatch(/Enter your email/);
    for (const bad of ["ada", "ada@", "@example.com", "ada@example", "a b@example.com"]) {
      expect(emailError(bad), bad).toMatch(/valid email/);
    }
  });
});

describe("passwordError", () => {
  it("only requires something when signing in", () => {
    expect(passwordError("")).toMatch(/Enter your password/);
    expect(passwordError("x")).toBeNull();
  });
  it("requires the engine's minimum when registering", () => {
    expect(passwordError("short", { requireStrength: true })).toMatch(/at least 8/);
    expect(passwordError("long enough", { requireStrength: true })).toBeNull();
  });
});

describe("passwordStrength", () => {
  it("rises with length and variety", () => {
    expect(passwordStrength("")).toEqual({ score: 0, label: "" });
    expect(passwordStrength("abc").label).toBe("Too short");
    expect(passwordStrength("abcdefgh").score).toBe(1);
    expect(passwordStrength("abcdefghijkl").score).toBe(2);
    expect(passwordStrength("Abcdefghijkl").score).toBe(3);
    expect(passwordStrength("Abcdefghijk1!").score).toBe(4);
    expect(passwordStrength("correct-horse-9").score).toBeGreaterThanOrEqual(3);
  });
});

describe("nameError", () => {
  it("needs something, but not too much", () => {
    expect(nameError("  ", "project name")).toBe("Give it a project name.");
    expect(nameError("x".repeat(121))).toMatch(/under 120/);
    expect(nameError("Handbook")).toBeNull();
  });
});

describe("safeNext", () => {
  it("allows a path on this site", () => {
    expect(safeNext("/w/abc/projects?tab=teams")).toBe("/w/abc/projects?tab=teams");
  });
  it("refuses anything that could leave the site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil", "", null, undefined]) {
      expect(safeNext(bad as string | null), String(bad)).toBe("/w");
    }
  });
  it("does not bounce back to the sign-in screens or accept control characters", () => {
    expect(safeNext("/login?next=/x")).toBe("/w");
    expect(safeNext("/register")).toBe("/w");
    expect(safeNext("/w/\u0000x")).toBe("/w");
  });
  it("uses the fallback it is given", () => {
    expect(safeNext("nope", "/home")).toBe("/home");
  });
});
