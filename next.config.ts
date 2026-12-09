import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The UI talks to the engine straight from the browser (see NEXT_PUBLIC_API_URL).
  poweredByHeader: false,
  // the Docker image runs a self-contained server; `next start` and Vercel need no such thing
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};

export default config;
