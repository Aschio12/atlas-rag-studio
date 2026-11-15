import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The UI talks to the engine straight from the browser (see NEXT_PUBLIC_API_URL).
  poweredByHeader: false,
};

export default config;
