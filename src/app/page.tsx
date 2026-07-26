"use client";

import { useState } from "react";
import { Composer } from "@/components/Composer";
import { MessageList } from "@/components/MessageList";
import { ModelErrorCard } from "@/components/ModelErrorCard";
import { ModelsSkeleton } from "@/components/LoadingSkeleton";
import { Sidebar } from "@/components/Sidebar";
import { IconMenu } from "@/components/icons";
import { useChat } from "@/lib/useChat";

const FALLBACK_CONTEXT_LENGTH = 4096;

export default function Home() {
  const chat = useChat();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const contextLength = chat.selectedModelInfo?.contextLength || chat.settings.numCtx || FALLBACK_CONTEXT_LENGTH;
  const showSkeleton = chat.modelsLoading && chat.models.length === 0 && !chat.modelsError;

  return (
    <div className="flex min-h-screen w-full bg-zinc-950 text-zinc-100">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        models={chat.chatModels}
        selectedModel={chat.selectedModel}
        onSelectModel={chat.setSelectedModel}
        onRefreshModels={chat.refreshModels}
        modelsLoading={chat.modelsLoading}
        modelInfo={chat.selectedModelInfo}
        settings={chat.settings}
        onSettingsChange={chat.updateSettings}
        toolAvailability={chat.toolAvailability}
        tokens={chat.estimatedTokens}
        contextLength={contextLength}
        onCompact={chat.compact}
        isCompacting={chat.isCompacting}
        canCompact={chat.messages.length > 0}
        onNewChat={chat.newChat}
      />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3 md:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
            className="rounded-md p-1.5 text-zinc-400 hover:text-zinc-100"
          >
            <IconMenu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">Chatterbox</span>
        </header>

        {showSkeleton ? (
          <ModelsSkeleton />
        ) : chat.modelsError ? (
          <ModelErrorCard host={chat.host} message={chat.modelsError} onRetry={chat.refreshModels} />
        ) : (
          <>
            <MessageList
              messages={chat.messages}
              liveTurn={chat.liveTurn}
              isStreaming={chat.isStreaming}
              streamError={chat.streamError}
              onRetry={chat.retryLast}
            />
            {chat.compactionNote && (
              <div className="mx-auto w-full max-w-3xl px-4 pb-1 text-xs text-emerald-400/80">
                Compacted context: {chat.compactionNote.beforeTokens.toLocaleString()} →{" "}
                {chat.compactionNote.afterTokens.toLocaleString()} tokens ({chat.compactionNote.removedCount} messages
                summarized)
              </div>
            )}
            <Composer
              disabled={!chat.selectedModel || chat.isStreaming}
              isStreaming={chat.isStreaming}
              onSend={chat.sendMessage}
              onStop={chat.stopStreaming}
            />
          </>
        )}
      </div>
    </div>
  );
}
