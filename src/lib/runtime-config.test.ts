import { describe, expect, it } from "vitest";
import { configScript, fromEnvironment } from "./runtime-config";

describe("runtime config", () => {
  it("offers a demo account only when both halves are set", () => {
    expect(fromEnvironment({ ATLAS_DEMO_EMAIL: "v@example.com" }).demoEmail).toBeUndefined();
    expect(fromEnvironment({ ATLAS_DEMO_EMAIL: "v@example.com", ATLAS_DEMO_PASSWORD: "pw" })).toEqual(
      { apiUrl: undefined, demoEmail: "v@example.com", demoPassword: "pw" },
    );
  });

  it("writes a script that sets the engine address", () => {
    const target: { __ATLAS__?: { apiUrl?: string } } = {};
    new Function("window", configScript(fromEnvironment({ ATLAS_API_URL: "https://api.test" })))(target);
    expect(target.__ATLAS__?.apiUrl).toBe("https://api.test");
  });
});
