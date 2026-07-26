import type { ToolsResponse } from "@/lib/types";
import { TOOLS } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lets the UI grey out tools whose API key is not configured on the server. */
export async function GET() {
  const body: ToolsResponse = {
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      available: t.available,
      requiresEnv: t.requiresEnv,
    })),
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
