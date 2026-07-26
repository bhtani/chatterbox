"use client";

import { useEffect, useRef, useState } from "react";
import type { OllamaModel } from "@/lib/types";
import { IconBrain, IconChevronDown, IconEye, IconRefresh, IconWrench } from "./icons";

function formatBytes(bytes: number): string {
  if (!bytes) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)}${units[unit]}`;
}

function CapabilityChips({ model }: { model: OllamaModel }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      {model.supportsTools && (
        <span
          title="Supports tool calling"
          className="inline-flex items-center gap-0.5 rounded border border-emerald-400/30 bg-emerald-400/10 px-1 py-0.5 text-[10px] text-emerald-300"
        >
          <IconWrench className="h-2.5 w-2.5" /> tools
        </span>
      )}
      {model.supportsThinking && (
        <span
          title="Supports extended thinking"
          className="inline-flex items-center gap-0.5 rounded border border-violet-400/30 bg-violet-400/10 px-1 py-0.5 text-[10px] text-violet-300"
        >
          <IconBrain className="h-2.5 w-2.5" /> thinking
        </span>
      )}
      {model.supportsVision && (
        <span
          title="Supports image input"
          className="inline-flex items-center gap-0.5 rounded border border-sky-400/30 bg-sky-400/10 px-1 py-0.5 text-[10px] text-sky-300"
        >
          <IconEye className="h-2.5 w-2.5" /> vision
        </span>
      )}
    </span>
  );
}

interface ModelPickerProps {
  models: OllamaModel[];
  selected: string;
  onSelect: (name: string) => void;
  onRefresh: () => void;
  loading: boolean;
}

export function ModelPicker({ models, selected, onSelect, onRefresh, loading }: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectedModel = models.find((m) => m.name === selected);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="flex items-center gap-1.5" ref={rootRef}>
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left text-sm hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          <span className="min-w-0 flex-1 truncate">
            {selectedModel ? selectedModel.name : models.length ? "Select a model" : "No models available"}
          </span>
          <IconChevronDown className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <ul
            role="listbox"
            aria-label="Model"
            className="absolute z-20 mt-1 max-h-80 w-full min-w-[18rem] overflow-y-auto rounded-lg border border-white/10 bg-zinc-900 p-1 shadow-xl"
          >
            {models.length === 0 && <li className="px-2.5 py-2 text-sm text-zinc-500">No chat-capable models found.</li>}
            {models.map((m) => (
              <li key={m.name}>
                <button
                  type="button"
                  role="option"
                  aria-selected={m.name === selected}
                  onClick={() => {
                    onSelect(m.name);
                    setOpen(false);
                  }}
                  className={`flex w-full flex-col gap-1 rounded-md px-2.5 py-2 text-left text-sm hover:bg-white/10 ${
                    m.name === selected ? "bg-sky-500/10" : ""
                  }`}
                >
                  <span className="truncate font-medium text-zinc-100">{m.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                    {m.parameterSize && <span>{m.parameterSize}</span>}
                    {m.quantization && <span>{m.quantization}</span>}
                    {m.sizeBytes > 0 && <span>{formatBytes(m.sizeBytes)}</span>}
                    <CapabilityChips model={m} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        aria-label="Refresh model list"
        title="Refresh model list"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
      >
        <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
      </button>
    </div>
  );
}
