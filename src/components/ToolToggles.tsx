"use client";

import { TOOL_NAMES } from "@/lib/types";
import { IconAlertTriangle } from "./icons";

interface ToolTogglesProps {
  toolsEnabled: string[];
  onChange: (next: string[]) => void;
  toolsSupported: boolean;
  /** Per-tool server-side key presence. Missing entry = treat as available (unknown). */
  toolAvailability: Record<string, boolean>;
}

const TOOL_LIST: { key: string; label: string; description: string }[] = [
  { key: TOOL_NAMES.webSearch, label: "Web search", description: "Search the web for fresh results" },
  { key: TOOL_NAMES.webScrape, label: "Web scrape", description: "Fetch and read a single page" },
  { key: TOOL_NAMES.webCrawl, label: "Web crawl", description: "Follow links across a site" },
];

export function ToolToggles({ toolsEnabled, onChange, toolsSupported, toolAvailability }: ToolTogglesProps) {
  function toggle(key: string) {
    if (!toolsSupported || toolAvailability[key] === false) return;
    onChange(toolsEnabled.includes(key) ? toolsEnabled.filter((t) => t !== key) : [...toolsEnabled, key]);
  }

  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-zinc-500">Tools</span>
      {!toolsSupported && (
        <div className="mb-2 flex items-start gap-1.5 rounded-md border border-amber-400/20 bg-amber-400/[0.06] px-2 py-1.5 text-[11px] text-amber-300">
          <IconAlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span>This model has no tool-calling support, so web search is unavailable.</span>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        {TOOL_LIST.map((tool) => {
          const noKey = toolAvailability[tool.key] === false;
          const disabled = !toolsSupported || noKey;
          const checked = toolsEnabled.includes(tool.key) && !disabled;
          const title = !toolsSupported
            ? "Unavailable: the selected model doesn't support tool calling"
            : noKey
              ? "Unavailable: the server is missing this tool's API key"
              : tool.description;
          return (
            <label
              key={tool.key}
              title={title}
              className={`flex items-center justify-between gap-2 rounded-md border border-white/10 px-2.5 py-1.5 text-sm ${
                disabled ? "cursor-not-allowed bg-white/[0.02] opacity-50" : "bg-white/5"
              }`}
            >
              <span className="text-zinc-200">
                {tool.label}
                {noKey && toolsSupported && <span className="ml-1 text-[10px] text-amber-400/70">no key</span>}
              </span>
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => toggle(tool.key)}
                aria-label={tool.label}
                className="h-4 w-4 accent-sky-500"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
