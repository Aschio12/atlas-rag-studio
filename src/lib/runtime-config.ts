/**
 * Settings the server hands to the browser when it starts (see app/config.js/route.ts), so one
 * built image can run against any engine. A build without them uses NEXT_PUBLIC_API_URL.
 */
export type RuntimeConfig = {
  apiUrl?: string;
  /** A public demo's read-only account, offered on the sign-in page. */
  demoEmail?: string;
  demoPassword?: string;
};

declare global {
  interface Window {
    __ATLAS__?: RuntimeConfig;
  }
}

export const runtimeConfig = (): RuntimeConfig =>
  (typeof window === "undefined" ? undefined : window.__ATLAS__) ?? {};

export function fromEnvironment(env: Record<string, string | undefined>): RuntimeConfig {
  const demo = env.ATLAS_DEMO_EMAIL && env.ATLAS_DEMO_PASSWORD;
  return {
    apiUrl: env.ATLAS_API_URL || undefined,
    demoEmail: demo ? env.ATLAS_DEMO_EMAIL : undefined,
    demoPassword: demo ? env.ATLAS_DEMO_PASSWORD : undefined,
  };
}

export const configScript = (config: RuntimeConfig) => `window.__ATLAS__=${JSON.stringify(config)};`;
