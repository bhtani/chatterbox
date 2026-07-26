"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ChatMessage,
  ChatRequest,
  CompactRequest,
  CompactResponse,
  ModelsError,
  ModelsResponse,
  OllamaModel,
  StreamEvent,
  ToolCall,
  ToolsResponse,
  Usage,
} from "./types";
import { estimateConversationTokens, estimateMessageTokens } from "./tokens";

/**
 * Client-only chat state machine: model loading, streaming (SSE parsing),
 * settings, and sessionStorage persistence. No `localStorage`, no DB — the
 * user explicitly wants history scoped to the browser tab/session only.
 */

const SESSION_KEY = "chatterbox:session:v1";
/** Mirrors src/lib/config.ts COMPACT_THRESHOLD. That file is server-only and
 * must not be imported from client code, so the value is hardcoded here. */
export const COMPACT_THRESHOLD = 0.75;

export interface ChatSettings {
  systemPrompt: string;
  temperature: number;
  topP: number;
  numCtx: number;
  think: boolean;
  toolsEnabled: string[];
}

export interface ToolChip {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  status: "pending" | "done" | "failed";
  summary?: string;
  data?: unknown;
}

export interface LiveTurn {
  thinking: string;
  content: string;
  toolChips: ToolChip[];
}

export interface CompactionNote {
  beforeTokens: number;
  afterTokens: number;
  removedCount: number;
}

const DEFAULT_SETTINGS: ChatSettings = {
  systemPrompt: "",
  temperature: 0.8,
  topP: 0.9,
  numCtx: 4096,
  think: false,
  toolsEnabled: [],
};

function genId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PersistedSession {
  selectedModel: string;
  messages: ChatMessage[];
  settings: ChatSettings;
}

function loadPersisted(): PersistedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSession>;
    return {
      selectedModel: parsed.selectedModel ?? "",
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

function annotateTokens(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((m) => (typeof m.tokens === "number" ? m : { ...m, tokens: estimateMessageTokens(m) }));
}

export function useChat() {
  // ---- models ----
  const [models, setModels] = useState<OllamaModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [host, setHost] = useState<string>("");

  // The user's explicit model pick (or the one restored from sessionStorage).
  // The *effective* selectedModel below falls back to an auto-picked default
  // when this is empty or no longer valid, so no effect is needed to keep it
  // in sync as the model list loads.
  const [explicitModel, setExplicitModel] = useState<string>("");
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_SETTINGS);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [liveTurn, setLiveTurn] = useState<LiveTurn | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);

  const [isCompacting, setIsCompacting] = useState(false);
  const [compactionNote, setCompactionNote] = useState<CompactionNote | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // ---- hydrate from sessionStorage once on mount ----
  // sessionStorage is a browser-only external system, so this can only be
  // read after mount; state starts at the SSR-safe defaults above and is
  // synced here to avoid a hydration mismatch.
  /* eslint-disable react-hooks/set-state-in-effect -- one-time sync from an external store (sessionStorage) on mount; can't be derived during render without risking a hydration mismatch */
  useEffect(() => {
    const persisted = loadPersisted();
    if (persisted) {
      setExplicitModel(persisted.selectedModel);
      setMessages(annotateTokens(persisted.messages));
      setSettings(persisted.settings);
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // ---- models fetch ----
  const fetchModels = useCallback(async () => {
    setModelsLoading(true);
    setModelsError(null);
    try {
      const res = await fetch("/api/models");
      const json = (await res.json()) as ModelsResponse | ModelsError;
      if (!res.ok || "error" in json) {
        const err = json as ModelsError;
        setHost(err.host ?? "");
        setModelsError(err.error || "Failed to load models");
        setModels([]);
        return;
      }
      setModels(json.models);
      setHost(json.host);
    } catch (e) {
      setModelsError(e instanceof Error ? e.message : "Failed to reach the server");
      setModels([]);
    } finally {
      setModelsLoading(false);
    }
  }, []);

  // Fetching from the Ollama-backed API on mount is an external-system sync
  // (no data-fetching library is in this project's dependency set), so a
  // one-shot effect is the correct tool here.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch on mount
    fetchModels();
  }, [fetchModels]);

  // ---- tool key availability (which API keys the server actually has) ----
  const [toolAvailability, setToolAvailability] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    fetch("/api/tools")
      .then((r) => (r.ok ? (r.json() as Promise<ToolsResponse>) : null))
      .then((json) => {
        if (cancelled || !json) return;
        const map: Record<string, boolean> = {};
        for (const t of json.tools) map[t.name] = t.available;
        setToolAvailability(map);
      })
      .catch(() => {
        /* leave empty; UI treats unknown tools as unavailable */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const chatModels = useMemo(() => models.filter((m) => !m.isEmbedding), [models]);

  // Effective selection: the user's explicit pick if it's still a valid
  // chat-capable model, otherwise the first tool-capable model (or just the
  // first model). Fully derived during render — no effect required.
  const selectedModel = useMemo(() => {
    if (explicitModel && chatModels.some((m) => m.name === explicitModel)) return explicitModel;
    if (chatModels.length === 0) return "";
    const toolCapable = chatModels.find((m) => m.supportsTools);
    return (toolCapable ?? chatModels[0]).name;
  }, [explicitModel, chatModels]);

  const selectedModelInfo = useMemo(
    () => chatModels.find((m) => m.name === selectedModel),
    [chatModels, selectedModel],
  );

  // User-initiated model switch: reset num_ctx to the new model's context
  // length and drop settings it doesn't support. This runs from the click
  // handler, not an effect, since it's a direct response to the user action.
  const setSelectedModel = useCallback(
    (name: string) => {
      setExplicitModel(name);
      const info = chatModels.find((m) => m.name === name);
      if (!info) return;
      setSettings((s) => ({
        ...s,
        numCtx: info.contextLength > 0 ? info.contextLength : s.numCtx,
        think: info.supportsThinking ? s.think : false,
        toolsEnabled: info.supportsTools ? s.toolsEnabled : [],
      }));
    },
    [chatModels],
  );

  const updateSettings = useCallback((patch: Partial<ChatSettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  // ---- persist to sessionStorage on change ----
  // Writes to an external store, not React state, so it isn't flagged by
  // (and doesn't need an exemption from) react-hooks/set-state-in-effect.
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const payload: PersistedSession = { selectedModel, messages, settings };
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // storage unavailable or full; nothing we can do client-side.
    }
  }, [hydrated, selectedModel, messages, settings]);

  // ---- streaming ----
  const runChat = useCallback(
    async (history: ChatMessage[]) => {
      if (!selectedModel) return;
      setIsStreaming(true);
      setStreamError(null);
      setUsage(null);
      setLiveTurn({ thinking: "", content: "", toolChips: [] });

      const controller = new AbortController();
      abortRef.current = controller;

      const body: ChatRequest = {
        model: selectedModel,
        messages: history,
        systemPrompt: settings.systemPrompt || undefined,
        temperature: settings.temperature,
        topP: settings.topP,
        numCtx: settings.numCtx,
        // Guard against stale settings from a previously-selected model that
        // supported tools/thinking when the current one doesn't, and drop tools
        // whose server-side API key is missing.
        toolsEnabled: selectedModelInfo?.supportsTools
          ? settings.toolsEnabled.filter((t) => toolAvailability[t] !== false)
          : [],
        think: selectedModelInfo?.supportsThinking ? settings.think : false,
      };

      const applyEvent = (event: StreamEvent) => {
        switch (event.type) {
          case "token":
            setLiveTurn((lt) => (lt ? { ...lt, content: lt.content + event.text } : lt));
            break;
          case "thinking":
            setLiveTurn((lt) => (lt ? { ...lt, thinking: lt.thinking + event.text } : lt));
            break;
          case "tool_call":
            setLiveTurn((lt) =>
              lt
                ? {
                    ...lt,
                    toolChips: [
                      ...lt.toolChips,
                      {
                        callId: event.call.id,
                        name: event.call.name,
                        args: event.call.arguments,
                        status: "pending",
                      },
                    ],
                  }
                : lt,
            );
            break;
          case "tool_result":
            setLiveTurn((lt) =>
              lt
                ? {
                    ...lt,
                    toolChips: lt.toolChips.map((c) =>
                      c.callId === event.callId
                        ? { ...c, status: event.ok ? "done" : "failed", summary: event.summary, data: event.data }
                        : c,
                    ),
                  }
                : lt,
            );
            break;
          case "done":
            setMessages((prev) => annotateTokens([...prev, ...event.messages]));
            setUsage(event.usage);
            setLiveTurn(null);
            break;
          case "error":
            setStreamError(event.message);
            break;
        }
      };

      const handleFrame = (frame: string) => {
        const dataLine = frame
          .split("\n")
          .find((l) => l.startsWith("data:"));
        if (!dataLine) return;
        const jsonStr = dataLine.slice(5).trim();
        if (!jsonStr) return;
        try {
          applyEvent(JSON.parse(jsonStr) as StreamEvent);
        } catch {
          // Malformed frame; skip it rather than crashing the stream.
        }
      };

      const commitLiveTurnAsPartial = () => {
        setLiveTurn((lt) => {
          if (!lt) return null;
          if (!lt.content && !lt.thinking && lt.toolChips.length === 0) return null;
          const partial: ChatMessage = {
            id: genId(),
            role: "assistant",
            content: lt.content,
            thinking: lt.thinking || undefined,
            toolCalls: lt.toolChips.length
              ? lt.toolChips.map((c): ToolCall => ({ id: c.callId, name: c.name, arguments: c.args }))
              : undefined,
            createdAt: Date.now(),
            model: selectedModel,
          };
          setMessages((prev) => annotateTokens([...prev, partial]));
          return null;
        });
      };

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          let message = `Request failed (${res.status})`;
          try {
            const json: unknown = await res.json();
            if (json && typeof json === "object" && "error" in json) {
              message = String((json as { error: unknown }).error);
            }
          } catch {
            // no JSON body; keep default message
          }
          throw new Error(message);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const { value, done: readerDone } = await reader.read();
          if (readerDone) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIndex = buffer.indexOf("\n\n");
          while (sepIndex !== -1) {
            const frame = buffer.slice(0, sepIndex);
            buffer = buffer.slice(sepIndex + 2);
            handleFrame(frame);
            sepIndex = buffer.indexOf("\n\n");
          }
        }
        if (buffer.trim()) handleFrame(buffer);
      } catch (e) {
        if (controller.signal.aborted) {
          commitLiveTurnAsPartial();
        } else {
          setStreamError(e instanceof Error ? e.message : "Something went wrong");
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [selectedModel, settings, selectedModelInfo, toolAvailability],
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming || !selectedModel) return;
      const userMessage: ChatMessage = {
        id: genId(),
        role: "user",
        content: trimmed,
        createdAt: Date.now(),
        tokens: estimateMessageTokens({ id: "", role: "user", content: trimmed, createdAt: 0 }),
      };
      setStreamError(null);
      setMessages((prev) => {
        const next = [...prev, userMessage];
        void runChat(next);
        return next;
      });
    },
    [isStreaming, selectedModel, runChat],
  );

  const retryLast = useCallback(() => {
    if (isStreaming) return;
    setStreamError(null);
    void runChat(messages);
  }, [isStreaming, messages, runChat]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const newChat = useCallback(() => {
    setMessages([]);
    setUsage(null);
    setStreamError(null);
    setLiveTurn(null);
    setCompactionNote(null);
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  }, []);

  // ---- compaction ----
  const compact = useCallback(async () => {
    if (!selectedModel || isCompacting || isStreaming || messages.length === 0) return;
    setIsCompacting(true);
    try {
      const body: CompactRequest = { model: selectedModel, messages };
      const res = await fetch("/api/compact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        let message = `Compaction failed (${res.status})`;
        try {
          const json: unknown = await res.json();
          if (json && typeof json === "object" && "error" in json) {
            message = String((json as { error: unknown }).error);
          }
        } catch {
          // ignore
        }
        throw new Error(message);
      }
      const json = (await res.json()) as CompactResponse;
      setMessages(annotateTokens([json.summary, ...json.kept]));
      setUsage(null);
      setCompactionNote({
        beforeTokens: json.beforeTokens,
        afterTokens: json.afterTokens,
        removedCount: json.removedCount,
      });
    } catch (e) {
      setStreamError(e instanceof Error ? e.message : "Compaction failed");
    } finally {
      setIsCompacting(false);
    }
  }, [selectedModel, isCompacting, isStreaming, messages]);

  const estimatedTokens = useMemo(() => {
    if (usage) return usage.totalTokens;
    return estimateConversationTokens(messages, settings.systemPrompt || undefined);
  }, [usage, messages, settings.systemPrompt]);

  return {
    // models
    models,
    chatModels,
    modelsLoading,
    modelsError,
    host,
    refreshModels: fetchModels,
    selectedModel,
    setSelectedModel,
    selectedModelInfo,
    toolAvailability,

    // settings
    settings,
    updateSettings,

    // messages / streaming
    messages,
    liveTurn,
    isStreaming,
    streamError,
    usage,
    estimatedTokens,
    sendMessage,
    stopStreaming,
    retryLast,
    newChat,

    // compaction
    isCompacting,
    compact,
    compactionNote,
  };
}
