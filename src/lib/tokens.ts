/**
 * No tokenizer dependency: chars/4 heuristic. Runs on client and server, so
 * this file must stay free of Node-only or config imports.
 */

import type { ChatMessage } from "@/lib/types";

const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  if (!text) return 1;
  return Math.max(1, Math.ceil(text.length / CHARS_PER_TOKEN));
}

/** content + thinking + JSON of toolCalls, plus a flat per-message overhead. */
export function estimateMessageTokens(m: ChatMessage): number {
  let text = m.content ?? "";
  if (m.thinking) text += m.thinking;
  if (m.toolCalls && m.toolCalls.length > 0) text += JSON.stringify(m.toolCalls);
  return estimateTokens(text) + 4;
}

export function estimateConversationTokens(
  messages: ChatMessage[],
  systemPrompt?: string
): number {
  let total = messages.reduce((sum, m) => sum + estimateMessageTokens(m), 0);
  if (systemPrompt) total += estimateTokens(systemPrompt) + 4;
  return total;
}
