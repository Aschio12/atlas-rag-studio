import { configScript, fromEnvironment } from "@/lib/runtime-config";

// read when asked, not when the app is built
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(configScript(fromEnvironment(process.env)), {
    headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" },
  });
}
