export function ModelsSkeleton() {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-3" role="status" aria-label="Loading models">
        <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-full animate-pulse rounded bg-white/10" />
        <div className="h-3 w-5/6 animate-pulse rounded bg-white/10" />
        <div className="h-3 w-4/6 animate-pulse rounded bg-white/10" />
        <span className="sr-only">Loading available models…</span>
      </div>
    </div>
  );
}
