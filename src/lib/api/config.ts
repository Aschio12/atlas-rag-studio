/** Where the engine lives. Set NEXT_PUBLIC_API_URL; the default is the engine's dev address. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
