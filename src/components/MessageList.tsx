"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChatMessage, ToolCall } from "@/lib/types";
import type { LiveTurn } from "@/lib/useChat";
import { Markdown } from "./Markdown";
import { MessageBubble, SummaryBubble, ToolMessageBubble } from "./MessageBubble";
import { ReasoningDisclosure } from "./ReasoningDisclosure";
import { ToolCallChip } from "./ToolCallChip";
import { IconAlertTriangle, IconLoader, IconRefresh } from "./icons";

interface MessageListProps {
  messages: ChatMessage[];
  liveTurn: LiveTurn | null;
  isStreaming: boolean;
  streamError: string | null;
  onRetry: () => void;
}

const NEAR_BOTTOM_PX = 120;

export function MessageList({ messages, liveTurn, isStreaming, streamError, onRetry }: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stickToBottom, setStickToBottom] = useState(true);

  const callMap = useMemo(() => {
    const map = new Map<string, ToolCall>();
    for (const m of messages) {
      if (m.toolCalls) {
        for (const c of m.toolCalls) map.set(c.id, c);
      }
    }
    return map;
  }, [messages]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !stickToBottom) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, liveTurn, stickToBottom]);

  function handleScroll() {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setStickToBottom(distanceFromBottom < NEAR_BOTTOM_PX);
  }

  const hasLiveContent = Boolean(
    liveTurn && (liveTurn.thinking || liveTurn.content || liveTurn.toolChips.length > 0),
  );
  const showLive = isStreaming && liveTurn;

  return (
    <div ref={containerRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-6">
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-4">
        {messages.length === 0 && !showLive && (
          <div className="mt-16 text-center text-sm text-zinc-500">
            Start a conversation. Messages stay in this browser tab only — nothing is saved after you close it.
          </div>
        )}

        {messages.map((m) => {
          if (m.isSummary) return <SummaryBubble key={m.id} message={m} />;
          if (m.role === "tool") {
            return <ToolMessageBubble key={m.id} message={m} call={m.toolCallId ? callMap.get(m.toolCallId) : undefined} />;
          }
          if (m.role === "system") return null;
          return <MessageBubble key={m.id} message={m} />;
        })}

        {showLive && liveTurn && (
          <div className="flex w-full min-w-0 justify-start">
            <div className="w-full min-w-0 max-w-full">
              {liveTurn.thinking && (
                <ReasoningDisclosure text={liveTurn.thinking} autoCollapse={liveTurn.content.length > 0} />
              )}
              {liveTurn.toolChips.map((c) => (
                <ToolCallChip key={c.callId} name={c.name} args={c.args} status={c.status} summary={c.summary} data={c.data} />
              ))}
              {liveTurn.content ? (
                <Markdown content={liveTurn.content} />
              ) : !hasLiveContent ? (
                <div className="flex items-center gap-2 text-sm text-zinc-500">
                  <IconLoader className="h-4 w-4 animate-spin" />
                  Thinking…
                </div>
              ) : null}
            </div>
          </div>
        )}

        {streamError && (
          <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/[0.06] px-4 py-3 text-sm text-red-300">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="break-words">{streamError}</p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-red-500/30 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400"
              >
                <IconRefresh className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
