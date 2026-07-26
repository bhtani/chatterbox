/**
 * web_search — Tavily Search API.
 * Docs verified 2026-07-26: POST https://api.tavily.com/search,
 * `Authorization: Bearer <key>`, response results live at `results[]`,
 * optional LLM answer at `answer`.
 */
import { TAVILY_API_KEY } from "@/lib/config";
import { TOOL_NAMES, type ToolResult } from "@/lib/types";
import type { ToolDef } from "./index";

interface TavilyResult {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

interface TavilySearchResponse {
  query?: string;
  answer?: string;
  results?: TavilyResult[];
}

const SEARCH_TIMEOUT_MS = 20_000;
// Keep well under the model's context budget; search results are supporting
// material, not the whole answer.
const TEXT_BUDGET = 4000;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Truncate at a word boundary within budget, appending a marker. */
function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const marker = "…[truncated]";
  const budget = Math.max(0, maxChars - marker.length);
  let cut = text.slice(0, budget);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > budget * 0.5) cut = cut.slice(0, lastSpace);
  return cut + marker;
}

async function safeReadText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return "";
  }
}

function errMessage(err: unknown): string {
  if (err instanceof DOMException && err.name === "TimeoutError") return "request timed out";
  if (err instanceof Error) return err.message;
  return "unknown error";
}

async function run(args: Record<string, unknown>): Promise<ToolResult> {
  if (!TAVILY_API_KEY) {
    return {
      ok: false,
      summary: "web_search unavailable — no Tavily API key configured",
      text: "web_search failed: TAVILY_API_KEY is not configured on the server, so this tool is unavailable.",
      data: null,
    };
  }

  const query = typeof args.query === "string" ? args.query.trim() : "";
  if (!query) {
    return {
      ok: false,
      summary: "web_search failed — missing query",
      text: "web_search failed: the 'query' argument is required and must be a non-empty string.",
      data: null,
    };
  }

  const maxResults = clampInt(args.max_results, 1, 10, 5);
  const searchDepth = args.search_depth === "advanced" ? "advanced" : "basic";

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TAVILY_API_KEY}`,
      },
      body: JSON.stringify({
        query,
        max_results: maxResults,
        search_depth: searchDepth,
        include_answer: true,
      }),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      const bodyText = await safeReadText(res);
      const hint = res.status === 401 ? " The Tavily API key is invalid." : "";
      return {
        ok: false,
        summary: `web_search failed — ${res.status} ${res.statusText}`,
        text: `web_search failed: ${res.status} ${res.statusText} from Tavily${bodyText ? ` — ${bodyText}` : ""}.${hint}`,
        data: null,
      };
    }

    const json = (await res.json()) as TavilySearchResponse;
    const results = Array.isArray(json.results) ? json.results : [];

    const lines: string[] = [];
    if (json.answer) {
      lines.push(`Answer: ${json.answer}`, "");
    }
    results.forEach((r, i) => {
      lines.push(`${i + 1}. ${r.title ?? "Untitled"} — ${r.url ?? ""}`);
      if (r.content) lines.push(r.content);
      lines.push("");
    });

    const text = truncate(lines.join("\n").trim() || "No results found.", TEXT_BUDGET);

    return {
      ok: true,
      summary: `Searched "${query}" — ${results.length} result${results.length === 1 ? "" : "s"}`,
      text,
      data: { query: json.query ?? query, answer: json.answer, results },
    };
  } catch (err) {
    return {
      ok: false,
      summary: "web_search failed — request error",
      text: `web_search failed: ${errMessage(err)}`,
      data: null,
    };
  }
}

export const webSearchTool: ToolDef = {
  name: TOOL_NAMES.webSearch,
  description:
    "Search the web for current information via Tavily. Returns an LLM-ready answer plus a ranked list of sources with snippets.",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "The search query.",
      },
      max_results: {
        type: "integer",
        minimum: 1,
        maximum: 10,
        default: 5,
        description: "Number of results to return.",
      },
      search_depth: {
        type: "string",
        enum: ["basic", "advanced"],
        default: "basic",
        description: "Use 'advanced' for higher-relevance results at higher cost/latency.",
      },
    },
    required: ["query"],
  },
  requiresEnv: "TAVILY_API_KEY",
  available: Boolean(TAVILY_API_KEY),
  run,
};
