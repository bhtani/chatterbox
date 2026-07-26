/**
 * Shared contracts between the API routes, the tool registry and the UI.
 * Nothing in here imports runtime code, so it is safe on both sides.
 */

export type Role = "system" | "user" | "assistant" | "tool";

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ToolResult {
  /** false when the tool threw or the upstream API returned a non-2xx. */
  ok: boolean;
  /** One-line human summary rendered in the UI chip. */
  summary: string;
  /** What is fed back to the model as the `tool` message content. */
  text: string;
  /** Raw payload, kept for the expandable panel in the UI. */
  data: unknown;
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  /** Present on assistant turns that requested tools. */
  toolCalls?: ToolCall[];
  /** Present on `tool` messages, links back to the ToolCall.id. */
  toolCallId?: string;
  toolName?: string;
  /** Result metadata for `tool` messages, used for rendering. */
  toolResult?: Omit<ToolResult, "text">;
  /** Reasoning stream from thinking-capable models. */
  thinking?: string;
  createdAt: number;
  model?: string;
  /** True when this message is a compaction summary standing in for older turns. */
  isSummary?: boolean;
  /** Number of original messages this summary replaced. */
  replacedCount?: number;
  /** Estimated token count, filled in client-side. */
  tokens?: number;
}

export interface OllamaModel {
  name: string;
  family: string;
  parameterSize: string;
  quantization: string;
  contextLength: number;
  sizeBytes: number;
  capabilities: string[];
  supportsTools: boolean;
  supportsThinking: boolean;
  supportsVision: boolean;
  isEmbedding: boolean;
}

export interface ModelsResponse {
  models: OllamaModel[];
  host: string;
}

export interface ModelsError {
  error: string;
  host: string;
}

export interface ChatRequest {
  model: string;
  /** Full conversation, excluding the system prompt. */
  messages: ChatMessage[];
  systemPrompt?: string;
  temperature?: number;
  topP?: number;
  /** Context window to request from Ollama (`options.num_ctx`). */
  numCtx?: number;
  /** Names of tools the user has switched on for this turn. */
  toolsEnabled?: string[];
  /** Ask a thinking-capable model to emit reasoning. */
  think?: boolean;
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Context window the model was run with, for the fill meter. */
  contextLength: number;
}

/** Server-sent events emitted by POST /api/chat, one JSON object per `data:` line. */
export type StreamEvent =
  | { type: "token"; text: string }
  | { type: "thinking"; text: string }
  | { type: "tool_call"; call: ToolCall }
  | {
      type: "tool_result";
      callId: string;
      name: string;
      ok: boolean;
      summary: string;
      data: unknown;
    }
  /** Terminal success. `messages` are every message produced this turn, in order. */
  | { type: "done"; messages: ChatMessage[]; usage: Usage }
  | { type: "error"; message: string };

export interface CompactRequest {
  model: string;
  messages: ChatMessage[];
  /** How many trailing messages to leave untouched. Default 4. */
  keepLast?: number;
}

export interface CompactResponse {
  /** The summary message, already flagged with isSummary. */
  summary: ChatMessage;
  /** Messages to keep after the summary, in order. */
  kept: ChatMessage[];
  removedCount: number;
  beforeTokens: number;
  afterTokens: number;
}

export interface ToolInfo {
  name: string;
  description: string;
  /** False when the server is missing this tool's API key. */
  available: boolean;
  requiresEnv: string;
}

export interface ToolsResponse {
  tools: ToolInfo[];
}

export const TOOL_NAMES = {
  webSearch: "web_search",
  webScrape: "web_scrape",
  webCrawl: "web_crawl",
} as const;
