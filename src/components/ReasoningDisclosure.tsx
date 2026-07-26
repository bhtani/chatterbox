"use client";

import { useState } from "react";
import { IconBrain, IconChevronRight } from "./icons";

interface ReasoningDisclosureProps {
  text: string;
  /** Collapse once the visible answer starts (or immediately, for finished messages). */
  autoCollapse: boolean;
}

export function ReasoningDisclosure({ text, autoCollapse }: ReasoningDisclosureProps) {
  const [open, setOpen] = useState(!autoCollapse);
  // Adjust state during render (React's recommended alternative to an
  // effect here) when autoCollapse flips to true, e.g. once the answer
  // starts streaming. The user can still reopen it afterwards.
  const [collapsedFor, setCollapsedFor] = useState(autoCollapse);
  if (autoCollapse && !collapsedFor) {
    setCollapsedFor(true);
    setOpen(false);
  }

  if (!text) return null;

  return (
    <div className="mb-2 max-w-full rounded-lg border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-zinc-400 hover:text-zinc-200"
      >
        <IconChevronRight className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
        <IconBrain className="h-3.5 w-3.5 shrink-0" />
        Reasoning
      </button>
      {open && (
        <div className="max-w-full overflow-x-auto whitespace-pre-wrap px-3 pb-3 text-xs leading-6 text-zinc-500">
          {text}
        </div>
      )}
    </div>
  );
}
