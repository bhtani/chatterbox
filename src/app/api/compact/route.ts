import { NextResponse, type NextRequest } from "next/server";
import type { CompactRequest, CompactResponse } from "@/lib/types";
import { compactConversation } from "@/lib/compact";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CompactRequest;
    const result: CompactResponse = await compactConversation(
      body.model,
      body.messages,
      body.keepLast ?? 4
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
