"use client";

import { IconAlertTriangle, IconRefresh } from "./icons";

interface ModelErrorCardProps {
  host: string;
  message: string;
  onRetry: () => void;
}

export function ModelErrorCard({ host, message, onRetry }: ModelErrorCardProps) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-red-500/30 bg-red-500/[0.06] p-5 text-center">
        <IconAlertTriangle className="mx-auto mb-3 h-6 w-6 text-red-400" />
        <p className="text-sm font-medium text-red-200">Can&apos;t reach Ollama at {host || "the configured host"}</p>
        {message && <p className="mt-1 text-xs text-red-300/70">{message}</p>}
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-red-500/30 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-400"
        >
          <IconRefresh className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    </div>
  );
}
