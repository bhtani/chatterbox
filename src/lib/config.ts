/** Server-only configuration. Never import this from a client component. */

export const OLLAMA_HOST = (
  process.env.OLLAMA_HOST ?? "http://192.168.122.1:11434"
).replace(/\/$/, "");

export const TAVILY_API_KEY = process.env.TAVILY_API_KEY ?? "";
export const FIRECRAWL_API_KEY = process.env.FIRECRAWL_API_KEY ?? "";

/** Upper bound on tool-call rounds per user turn, so a model cannot loop forever. */
export const MAX_TOOL_ROUNDS = Number(process.env.MAX_TOOL_ROUNDS ?? 5);

/** Fraction of the context window at which the UI nudges the user to compact. */
export const COMPACT_THRESHOLD = Number(process.env.COMPACT_THRESHOLD ?? 0.75);
