"use client";

import { useState } from "react";
import { IconAlertTriangle, IconCheck, IconChevronRight, IconLoader, IconWrench } from "./icons";

export interface ToolCallChipProps {
  name: string;
  args: Record<string, unknown>;
  status: "pending" | "done" | "failed";
  summary?: string;
  data?: unknown;
}

function summarizeArgs(args: Record<string, unknown>): string {
  const entries = Object.entries(args);
  if (entries.length === 0) return "";
  return entries.map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ");
}

export function ToolCallChip({ name, args, status, summary, data }: ToolCallChipProps) {
  const [open, setOpen] = useState(false);
  const expandable = status !== "pending";
  const argsSummary = summarizeArgs(args);

  return (
    <div className="mb-2 max-w-full rounded-lg border border-white/10 bg-white/[0.03] text-xs">
      <button
        type="button"
        onClick={() => expandable && setOpen((o) => !o)}
        aria-expanded={expandable ? open : undefined}
        disabled={!expandable}
        className="flex w-full items-center gap-2 px-3 py-2 text-left disabled:cursor-default"
      >
        {expandable ? (
          <IconChevronRight
            className={`h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform ${open ? "rotate-90" : ""}`}
          />
        ) : (
          <IconLoader className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-500" />
        )}
        <IconWrench className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        <span className="font-medium text-zinc-300">{name}</span>
        {argsSummary && <span className="min-w-0 flex-1 truncate text-zinc-500">{argsSummary}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {status === "pending" && <span className="text-zinc-500">running…</span>}
          {status === "done" && <IconCheck className="h-3.5 w-3.5 text-emerald-400" />}
          {status === "failed" && <IconAlertTriangle className="h-3.5 w-3.5 text-red-400" />}
        </span>
      </button>
      {expandable && open && (
        <div className="border-t border-white/10 px-3 py-2">
          {summary && <p className="mb-2 text-zinc-400">{summary}</p>}
          <pre className="max-w-full overflow-x-auto rounded-md bg-black/40 p-2 text-[11px] leading-5 text-zinc-400">
            {JSON.stringify(data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
