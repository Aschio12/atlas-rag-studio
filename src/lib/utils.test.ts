import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("joins classes and drops falsy ones", () => {
    expect(cn("a", false && "b", undefined, "c", { d: true, e: false })).toBe("a c d");
  });
  it("lets a later Tailwind class win", () => {
    expect(cn("px-2 text-sm", "px-4")).toBe("text-sm px-4");
    expect(cn("bg-primary", "bg-accent")).toBe("bg-accent");
  });
});
