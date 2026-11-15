import { describe, expect, it } from "vitest";
import { ApiError, describe as explain, fromResponse, networkError } from "./errors";

describe("fromResponse", () => {
  it("reads a problem document", () => {
    const e = fromResponse(404, {
      title: "Not found",
      status: 404,
      detail: "Workspace not found",
      request_id: "abc123",
    });
    expect(e).toBeInstanceOf(ApiError);
    expect([e.status, e.message, e.title, e.requestId]).toEqual([404, "Workspace not found", "Not found", "abc123"]);
    expect(e.isNetwork).toBe(false);
  });

  it("uses the response header when the body has no request id", () => {
    expect(fromResponse(500, {}, "from-header").requestId).toBe("from-header");
  });

  it("collects validation errors by field, keeping the first message of each", () => {
    const e = fromResponse(422, {
      detail: "The request is invalid.",
      errors: [
        { loc: ["body", "email"], msg: "must be a valid email address", type: "value_error" },
        { loc: ["body", "email"], msg: "second", type: "x" },
        { loc: ["body", "password"], msg: "String should have at least 8 characters", type: "x" },
      ],
    });
    expect(e.fieldErrors).toEqual({
      email: "must be a valid email address",
      password: "String should have at least 8 characters",
    });
  });

  it("copes with a plain-text or empty body", () => {
    expect(fromResponse(502, "  Bad gateway  ").message).toBe("Bad gateway");
    expect(fromResponse(500, "").message).toBe("The server answered 500");
    expect(fromResponse(500, null).message).toBe("The server answered 500");
    expect(fromResponse(500, "x".repeat(900)).message).toHaveLength(300);
  });

  it("remembers which upstream provider failed", () => {
    expect(fromResponse(502, { detail: "down", provider: "ollama" }).provider).toBe("ollama");
  });
});

describe("networkError", () => {
  it("has status 0 and says where it tried", () => {
    const e = networkError("http://localhost:8000");
    expect(e.isNetwork).toBe(true);
    expect(e.message).toContain("http://localhost:8000");
  });
});

describe("describe", () => {
  const msg = (status: number, extra: Record<string, unknown> = {}) =>
    explain(fromResponse(status, { detail: "the detail", ...extra }));

  it("explains an unreachable engine", () => {
    expect(explain(networkError("http://x")).message).toMatch(/Can't reach the engine/);
  });

  it("explains each family of failure in words", () => {
    expect(msg(401).message).toMatch(/session has ended/);
    expect(msg(403).message).toMatch(/permission/);
    expect(msg(404).message).toBe("the detail");
    expect(msg(409).message).toBe("the detail");
    expect(msg(413).message).toMatch(/too large/);
    expect(msg(429).message).toMatch(/Too many requests/);
    expect(msg(500).message).toMatch(/engine had a problem/);
  });

  it("shows the first validation problem with its field", () => {
    const e = fromResponse(422, { errors: [{ loc: ["body", "name"], msg: "must not be blank", type: "x" }] });
    expect(explain(e).message).toBe("name: must not be blank");
  });

  it("names the provider on a 502", () => {
    expect(msg(502, { provider: "qdrant" }).message).toContain("qdrant");
    expect(msg(502).message).toMatch(/depends on failed/);
  });

  it("offers the request id for a bug report", () => {
    expect(msg(500, { request_id: "r-1" }).detail).toBe("request r-1");
    expect(msg(500).detail).toBeUndefined();
  });

  it("never shows anything technical for an unknown error", () => {
    expect(explain(new Error("TypeError: x is undefined at foo.js:1")).message).not.toMatch(/foo\.js/);
  });
});
