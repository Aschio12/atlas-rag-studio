import { runtimeConfig } from "@/lib/runtime-config";

/**
 * Where the engine lives: ATLAS_API_URL when the server starts, else NEXT_PUBLIC_API_URL at build
 * time; the default is the engine's dev address.
 */
export const API_URL = (runtimeConfig().apiUrl ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
