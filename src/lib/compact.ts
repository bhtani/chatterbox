import { randomUUID } from "node:crypto";
import { OLLAMA_HOST } from "@/lib/config";
import type { ChatMessage, CompactResponse } from "@/lib/types";
import { estimateConversationTokens } from "@/lib/tokens";
import type { OllamaChatMessage } from "@/lib/ollama";

const SUMMARY_SYSTEM_PROMPT =
  "You are compacting a chat transcript. Write a dense, third-person recap of the " +
  "conversation below. Preserve: the user's goals and constraints, decisions made, " +
  "concrete facts, numbers and names, URLs found via tools, and any unresolved threads. " +
  "Output only the summary text — no preamble, no headers, no markdown.";

/**
 * True when cutting the conversation right before `messages[boundary]` keeps
 * both halves on clean turns, i.e. it neither starts the kept half mid tool
 * sequence nor strands a tool call in the summarized half without its result.
 */
function isCleanBoundary(messages: ChatMessage[], boundary: number): boolean {
  if (boundary <= 0 || boundary >= messages.length) return true;
  const before = messages[boundary - 1];
  const at = messages[boundary];
  if (at.role === "tool") return false;
  if (before.role === "assistant" && (before.toolCalls?.length ?? 0) > 0) return false;
  return true;
}

export async function compactConversation(
  model: string,
  messages: ChatMessage[],
  keepLast = 4
): Promise<CompactResponse> {
  const beforeTokens = estimateConversationTokens(messages);

  if (messages.length < keepLast + 2) {
    return {
      summary: {
        id: randomUUID(),
        role: "assistant",
        content: "",
        isSummary: true,
        replacedCount: 0,
        createdAt: Date.now(),
      },
      kept: messages,
      removedCount: 0,
      beforeTokens,
      afterTokens: beforeTokens,
    };
  }

  let boundary = messages.length - keepLast;
  while (boundary > 0 && !isCleanBoundary(messages, boundary)) {
    boundary -= 1;
  }

  const toSummarize = messages.slice(0, boundary);
  const kept = messages.slice(boundary);

  const transcript = toSummarize
    .map((m) => {
      const label = m.isSummary ? "PRIOR SUMMARY" : m.role.toUpperCase();
      return `${label}: ${m.content}`;
    })
    .join("\n\n");

  const wireMessages: OllamaChatMessage[] = [
    { role: "system", content: SUMMARY_SYSTEM_PROMPT },
    { role: "user", content: transcript },
  ];

  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: wireMessages,
      stream: false,
      options: { temperature: 0.2 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Ollama /api/chat (compact) failed: ${res.status} ${res.statusText}`);
  }

  const data = (await res.json()) as { message?: { content?: string } };
  const summaryText = (data.message?.content ?? "").trim();

  const summary: ChatMessage = {
    id: randomUUID(),
    role: "assistant",
    content: `[Context summary of ${toSummarize.length} earlier messages]\n\n${summaryText}`,
    isSummary: true,
    replacedCount: toSummarize.length,
    createdAt: Date.now(),
    model,
  };

  const afterTokens = estimateConversationTokens([summary, ...kept]);

  return {
    summary,
    kept,
    removedCount: toSummarize.length,
    beforeTokens,
    afterTokens,
  };
}
