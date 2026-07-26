"use client";

import { useState } from "react";
import type { ChatMessage, ToolCall } from "@/lib/types";
import { CopyButton } from "./CopyButton";
import { Markdown } from "./Markdown";
import { ReasoningDisclosure } from "./ReasoningDisclosure";
import { ToolCallChip } from "./ToolCallChip";
import { IconChevronRight } from "./icons";

export function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex w-full ${isUser ? "justify-end" : "justify-start"}`}>
      <div className={`group min-w-0 max-w-full ${isUser ? "max-w-[85%]" : "w-full"}`}>
        {!isUser && message.thinking && <ReasoningDisclosure text={message.thinking} autoCollapse />}
        {isUser ? (
          <div className="rounded-2xl bg-sky-600 px-4 py-2.5 text-[0.95rem] leading-7 text-white">
            <span className="whitespace-pre-wrap break-words">{message.content}</span>
          </div>
        ) : (
          message.content && <Markdown content={message.content} />
        )}
        {!isUser && message.content && (
          <div className="mt-1 flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <CopyButton text={message.content} label="Copy" />
          </div>
        )}
      </div>
    </div>
  );
}

export function SummaryBubble({ message }: { message: ChatMessage }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="my-1 w-full max-w-full rounded-lg border border-dashed border-amber-400/30 bg-amber-400/[0.04] text-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-amber-300/90"
      >
        <IconChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
        <span className="font-medium">Context summary — replaced {message.replacedCount ?? 0} messages</span>
      </button>
      {open && (
        <div className="max-w-full overflow-x-auto border-t border-amber-400/20 px-3 py-2 text-zinc-400">
          <Markdown content={message.content} />
        </div>
      )}
    </div>
  );
}

export function ToolMessageBubble({ message, call }: { message: ChatMessage; call?: ToolCall }) {
  const result = message.toolResult;
  return (
    <ToolCallChip
      name={message.toolName ?? call?.name ?? "tool"}
      args={call?.arguments ?? {}}
      status={result ? (result.ok ? "done" : "failed") : "pending"}
      summary={result?.summary}
      data={result?.data}
    />
  );
}
