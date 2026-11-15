import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useStoredValue } from "./use-stored";

describe("useStoredValue", () => {
  it("starts from the fallback and reads what was saved", () => {
    const empty = renderHook(() => useStoredValue("k1", "fallback"));
    expect(empty.result.current[0]).toBe("fallback");
    window.localStorage.setItem("k2", "saved");
    const saved = renderHook(() => useStoredValue("k2", "fallback"));
    expect(saved.result.current[0]).toBe("saved");
  });

  it("saves a change, shows it at once and shares it with other users of the key", () => {
    const a = renderHook(() => useStoredValue("k3", "x"));
    const b = renderHook(() => useStoredValue("k3", "x"));
    act(() => a.result.current[1]("changed"));
    expect(window.localStorage.getItem("k3")).toBe("changed");
    expect(a.result.current[0]).toBe("changed");
    expect(b.result.current[0]).toBe("changed");
  });

  it("follows a change made in another tab", () => {
    const hook = renderHook(() => useStoredValue("k4", "x"));
    act(() => {
      window.localStorage.setItem("k4", "from another tab");
      window.dispatchEvent(new StorageEvent("storage", { key: "k4" }));
    });
    expect(hook.result.current[0]).toBe("from another tab");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "other" })); // not ours: ignored
    });
    expect(hook.result.current[0]).toBe("from another tab");
  });

  it("still works for this visit when storage refuses writes or reads", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const hook = renderHook(() => useStoredValue("k5", "x"));
    act(() => hook.result.current[1]("kept in memory"));
    expect(hook.result.current[0]).toBe("kept in memory");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(renderHook(() => useStoredValue("k6", "fallback")).result.current[0]).toBe("fallback");
  });

  it("stops listening when it unmounts", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const hook = renderHook(() => useStoredValue("k7", "x"));
    hook.unmount();
    expect(remove).toHaveBeenCalledWith("storage", expect.any(Function));
  });
});
