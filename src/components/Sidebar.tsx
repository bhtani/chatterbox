"use client";

import { useState } from "react";
import type { OllamaModel } from "@/lib/types";
import type { ChatSettings } from "@/lib/useChat";
import { ContextMeter } from "./ContextMeter";
import { ModelPicker } from "./ModelPicker";
import { SettingsPanel } from "./SettingsPanel";
import { ToolToggles } from "./ToolToggles";
import { IconChevronRight, IconClose, IconPlus } from "./icons";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  models: OllamaModel[];
  selectedModel: string;
  onSelectModel: (name: string) => void;
  onRefreshModels: () => void;
  modelsLoading: boolean;
  modelInfo?: OllamaModel;
  settings: ChatSettings;
  onSettingsChange: (patch: Partial<ChatSettings>) => void;
  toolAvailability: Record<string, boolean>;
  tokens: number;
  contextLength: number;
  onCompact: () => void;
  isCompacting: boolean;
  canCompact: boolean;
  onNewChat: () => void;
}

export function Sidebar({
  open,
  onClose,
  models,
  selectedModel,
  onSelectModel,
  onRefreshModels,
  modelsLoading,
  modelInfo,
  settings,
  onSettingsChange,
  toolAvailability,
  tokens,
  contextLength,
  onCompact,
  isCompacting,
  canCompact,
  onNewChat,
}: SidebarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={onClose} aria-hidden="true" />}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 transform flex-col gap-5 overflow-y-auto border-r border-white/10 bg-zinc-950 px-4 py-4 transition-transform md:static md:z-auto md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold tracking-tight text-zinc-100">Chatterbox</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-md p-1 text-zinc-500 hover:text-zinc-200 md:hidden"
          >
            <IconClose className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          <IconPlus className="h-4 w-4" />
          New chat
        </button>

        <div>
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">Model</span>
          <ModelPicker
            models={models}
            selected={selectedModel}
            onSelect={onSelectModel}
            onRefresh={onRefreshModels}
            loading={modelsLoading}
          />
        </div>

        <ToolToggles
          toolsEnabled={settings.toolsEnabled}
          onChange={(next) => onSettingsChange({ toolsEnabled: next })}
          toolsSupported={Boolean(modelInfo?.supportsTools)}
          toolAvailability={toolAvailability}
        />

        <ContextMeter
          tokens={tokens}
          contextLength={contextLength}
          onCompact={onCompact}
          isCompacting={isCompacting}
          canCompact={canCompact}
        />

        <div className="border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            aria-expanded={settingsOpen}
            className="flex w-full items-center justify-between text-xs font-medium uppercase tracking-wide text-zinc-500 hover:text-zinc-300"
          >
            Settings
            <IconChevronRight className={`h-3.5 w-3.5 transition-transform ${settingsOpen ? "rotate-90" : ""}`} />
          </button>
          {settingsOpen && (
            <div className="mt-3">
              <SettingsPanel settings={settings} onChange={onSettingsChange} modelInfo={modelInfo} />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
