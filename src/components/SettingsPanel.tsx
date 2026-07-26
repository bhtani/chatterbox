"use client";

import type { OllamaModel } from "@/lib/types";
import type { ChatSettings } from "@/lib/useChat";

interface SettingsPanelProps {
  settings: ChatSettings;
  onChange: (patch: Partial<ChatSettings>) => void;
  modelInfo?: OllamaModel;
}

const FALLBACK_MAX_CTX = 131072;

export function SettingsPanel({ settings, onChange, modelInfo }: SettingsPanelProps) {
  const maxCtx = modelInfo?.contextLength && modelInfo.contextLength > 0 ? modelInfo.contextLength : FALLBACK_MAX_CTX;
  const thinkingSupported = Boolean(modelInfo?.supportsThinking);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <label htmlFor="system-prompt" className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">
          System prompt
        </label>
        <textarea
          id="system-prompt"
          value={settings.systemPrompt}
          onChange={(e) => onChange({ systemPrompt: e.target.value })}
          rows={3}
          placeholder="Optional instructions for the assistant…"
          className="w-full resize-y rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
          <label htmlFor="temperature">Temperature</label>
          <span>{settings.temperature.toFixed(2)}</span>
        </div>
        <input
          id="temperature"
          type="range"
          min={0}
          max={2}
          step={0.05}
          value={settings.temperature}
          onChange={(e) => onChange({ temperature: Number(e.target.value) })}
          className="w-full accent-sky-500"
        />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
          <label htmlFor="top-p">Top P</label>
          <span>{settings.topP.toFixed(2)}</span>
        </div>
        <input
          id="top-p"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings.topP}
          onChange={(e) => onChange({ topP: Number(e.target.value) })}
          className="w-full accent-sky-500"
        />
      </div>

      <div>
        <label htmlFor="num-ctx" className="mb-1 block text-xs font-medium uppercase tracking-wide text-zinc-500">
          Context window (num_ctx)
        </label>
        <input
          id="num-ctx"
          type="number"
          min={256}
          max={maxCtx}
          step={256}
          value={settings.numCtx}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (Number.isNaN(v)) return;
            onChange({ numCtx: Math.max(256, Math.min(v, maxCtx)) });
          }}
          className="w-full rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      <label
        title={
          thinkingSupported
            ? "Ask the model to emit reasoning"
            : "Unavailable: the selected model doesn't support thinking"
        }
        className={`flex items-center justify-between gap-2 rounded-md border border-white/10 px-2.5 py-2 text-sm ${
          thinkingSupported ? "bg-white/5" : "cursor-not-allowed bg-white/[0.02] opacity-50"
        }`}
      >
        <span className="text-zinc-200">Thinking</span>
        <input
          type="checkbox"
          checked={settings.think}
          disabled={!thinkingSupported}
          onChange={(e) => onChange({ think: e.target.checked })}
          aria-label="Enable thinking"
          className="h-4 w-4 accent-sky-500"
        />
      </label>
    </div>
  );
}
