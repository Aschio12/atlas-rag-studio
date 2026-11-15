import { afterEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "./token";

afterEach(() => tokenStore.clear());

describe("tokenStore", () => {
  it("keeps a token until it expires", () => {
    tokenStore.set("abc", 3600, 1_000);
    expect(tokenStore.get(2_000)).toBe("abc");
    expect(window.localStorage.getItem("atlas.token")).toContain("abc");
  });

  it("treats a token as expired slightly early and forgets it", () => {
    tokenStore.set("abc", 100, 0); // 100 s, minus the 10 s safety margin
    expect(tokenStore.get(89_000)).toBe("abc");
    expect(tokenStore.get(91_000)).toBeNull();
    expect(window.localStorage.getItem("atlas.token")).toBeNull();
  });

  it("returns null when nothing, or garbage, is stored", () => {
    expect(tokenStore.get()).toBeNull();
    window.localStorage.setItem("atlas.token", "{not json");
    expect(tokenStore.get()).toBeNull();
    window.localStorage.setItem("atlas.token", JSON.stringify({ token: 5 }));
    expect(tokenStore.get()).toBeNull();
  });

  it("tells subscribers when it changes, until they unsubscribe", () => {
    const listener = vi.fn();
    const off = tokenStore.subscribe(listener);
    tokenStore.set("x", 60);
    tokenStore.clear();
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    tokenStore.set("y", 60);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("still works for this visit when storage refuses writes", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    tokenStore.set("memory-token", 600);
    expect(tokenStore.get()).toBe("memory-token");
    tokenStore.clear();
    expect(tokenStore.get()).toBeNull();
  });
});
