"use client";

import { COMPACT_THRESHOLD } from "@/lib/useChat";
import { IconLoader } from "./icons";

interface ContextMeterProps {
  tokens: number;
  contextLength: number;
  onCompact: () => void;
  isCompacting: boolean;
  canCompact: boolean;
}

const RED_THRESHOLD = 0.9;

export function ContextMeter({ tokens, contextLength, onCompact, isCompacting, canCompact }: ContextMeterProps) {
  const ratio = contextLength > 0 ? tokens / contextLength : 0;
  const pct = Math.min(Math.max(ratio, 0) * 100, 100);
  const isRed = ratio >= RED_THRESHOLD;
  const isAmber = !isRed && ratio >= COMPACT_THRESHOLD;
  const barColor = isRed ? "bg-red-500" : isAmber ? "bg-amber-400" : "bg-sky-500";
  const pastThreshold = ratio >= COMPACT_THRESHOLD;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs text-zinc-500">
        <span>Context</span>
        <span>
          {tokens.toLocaleString()} / {contextLength ? contextLength.toLocaleString() : "?"}
        </span>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Context window usage"
      >
        <div className={`h-full rounded-full transition-[width] ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
      {canCompact && (
        <button
          type="button"
          onClick={onCompact}
          disabled={isCompacting}
          className={`mt-2 flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-60 ${
            pastThreshold
              ? "bg-amber-400 text-zinc-900 hover:bg-amber-300"
              : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
          }`}
        >
          {isCompacting && <IconLoader className="h-3.5 w-3.5 animate-spin" />}
          {isCompacting ? "Compacting…" : "Compact"}
        </button>
      )}
    </div>
  );
}
