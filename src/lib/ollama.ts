/**
 * Thin server-side client over the Ollama HTTP API. No caching, no retries —
 * callers decide how to handle failures.
 */

import { OLLAMA_HOST } from "@/lib/config";
import type { OllamaModel, Role } from "@/lib/types";

const LIST_MODELS_TIMEOUT_MS = 8000;

interface RawOllamaModel {
  name: string;
  model?: string;
  size?: number;
  modified_at?: string;
  digest?: string;
  details?: {
    family?: string;
    families?: string[];
    parameter_size?: string;
    quantization_level?: string;
    context_length?: number;
    embedding_length?: number;
    format?: string;
  };
  capabilities?: string[];
}

interface RawTagsResponse {
  models?: RawOllamaModel[];
}

interface RawShowResponse {
  capabilities?: string[];
  model_info?: Record<string, unknown>;
}

/**
 * /api/tags sometimes under-reports capabilities (observed: a qwen3-family
 * model that /api/show confirms is tool-capable came back as
 * capabilities:["completion"] only from /api/tags). Union both endpoints
 * per model so the UI never wrongly locks a model out of tool calling.
 * Failures here (model gone, timeout) fall back to the /api/tags value.
 */
async function fetchShowCapabilities(name: string): Promise<string[]> {
  try {
    const res = await fetch(`${OLLAMA_HOST}/api/show`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: name }),
      signal: AbortSignal.timeout(LIST_MODELS_TIMEOUT_MS),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as RawShowResponse;
    return data.capabilities ?? [];
  } catch {
    return [];
  }
}

export async function listModels(): Promise<OllamaModel[]> {
  const res = await fetch(`${OLLAMA_HOST}/api/tags`, {
    signal: AbortSignal.timeout(LIST_MODELS_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Ollama /api/tags failed: ${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as RawTagsResponse;
  const rawModels = data.models ?? [];

  const showCapabilities = await Promise.all(rawModels.map((m) => fetchShowCapabilities(m.name)));

  const models: OllamaModel[] = rawModels.map((m, i) => {
    const capabilities = Array.from(new Set([...(m.capabilities ?? []), ...showCapabilities[i]]));
    return {
      name: m.name,
      family: m.details?.family ?? "",
      parameterSize: m.details?.parameter_size ?? "",
      quantization: m.details?.quantization_level ?? "",
      contextLength: m.details?.context_length ?? 8192,
      sizeBytes: m.size ?? 0,
      capabilities,
      supportsTools: capabilities.includes("tools"),
      supportsThinking: capabilities.includes("thinking"),
      supportsVision: capabilities.includes("vision"),
      isEmbedding: capabilities.includes("embedding"),
    };
  });

  models.sort((a, b) => {
    if (a.supportsTools !== b.supportsTools) return a.supportsTools ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return models;
}

/**
 * Ollama's tool_calls[].function.arguments is normally an object already.
 * `index` identifies the call's slot when multiple tool calls stream across
 * separate chunks (one call per chunk, tagged by index) rather than arriving
 * together in a single array.
 */
export interface OllamaToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown> | string;
    index?: number;
  };
}

export interface OllamaChatMessage {
  role: Role;
  content: string;
  thinking?: string;
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
}

export interface OllamaChatChunkMessage {
  role: string;
  content?: string;
  thinking?: string;
  tool_calls?: OllamaToolCall[];
}

export interface OllamaChatChunk {
  message: OllamaChatChunkMessage;
  done: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
}

export interface ChatStreamOptions {
  temperature?: number;
  top_p?: number;
  num_ctx?: number;
}

export interface ChatStreamBody {
  model: string;
  messages: OllamaChatMessage[];
  tools?: unknown[];
  think?: boolean;
  options?: ChatStreamOptions;
}

/** Normalizes tool_calls[].function.arguments to an object, defensively. */
export function parseToolCallArguments(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // fall through to empty object below
    }
  }
  return {};
}

/** A single malformed NDJSON line should not abort an otherwise healthy stream. */
function parseChunk(line: string): OllamaChatChunk | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as OllamaChatChunk;
  } catch {
    return null;
  }
}

export async function* chatStream(
  body: ChatStreamBody,
  signal?: AbortSignal
): AsyncGenerator<OllamaChatChunk, void, unknown> {
  const res = await fetch(`${OLLAMA_HOST}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });

  if (!res.ok || !res.body) {
    // Ollama puts the useful part ("model not found", bad options) in the body.
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Ollama /api/chat failed: ${res.status} ${res.statusText}${detail ? ` — ${detail.slice(0, 400)}` : ""}`
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const chunk = parseChunk(line);
        if (chunk) yield chunk;
      }
    }
    const trailing = parseChunk(buffer);
    if (trailing) yield trailing;
  } finally {
    reader.releaseLock();
  }
}
