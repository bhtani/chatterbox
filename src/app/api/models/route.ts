import { NextResponse } from "next/server";
import { listModels } from "@/lib/ollama";
import { OLLAMA_HOST } from "@/lib/config";
import type { ModelsResponse, ModelsError } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const models = await listModels();
    const body: ModelsResponse = { models, host: OLLAMA_HOST };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const cause = err instanceof Error ? err.message : String(err);
    const body: ModelsError = {
      error: `Could not reach Ollama at ${OLLAMA_HOST}: ${cause}`,
      host: OLLAMA_HOST,
    };
    return NextResponse.json(body, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
