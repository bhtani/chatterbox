/**
 * web_scrape / web_crawl — Firecrawl API v2.
 * Docs verified 2026-07-26:
 *  - POST https://api.firecrawl.dev/v2/scrape -> { success, data: { markdown, metadata } }
 *  - POST https://api.firecrawl.dev/v2/crawl  -> { success, id }
 *  - GET  https://api.firecrawl.dev/v2/crawl/{id} -> { status: "scraping"|"completed"|"failed",
 *      total, completed, data: [{ markdown, metadata: { url, sourceURL, title } }] }
 * Both use `Authorization: Bearer <key>`.
 */
import { FIRECRAWL_API_KEY } from "@/lib/config";
import { TOOL_NAMES, type ToolResult } from "@/lib/types";
import type { ToolDef } from "./index";

interface FirecrawlPage {
  markdown?: string;
  metadata?: {
    title?: string;
    url?: string;
    sourceURL?: string;
  };
}

interface FirecrawlScrapeResponse {
  success?: boolean;
  data?: FirecrawlPage;
}

interface FirecrawlCrawlStartResponse {
  success?: boolean;
  id?: string;
}

interface FirecrawlCrawlStatusResponse {
  status?: "scraping" | "completed" | "failed";
  total?: number;
  completed?: number;
  data?: FirecrawlPage[];
}

const SCRAPE_TIMEOUT_MS = 20_000;
const CRAWL_REQUEST_TIMEOUT_MS = 20_000;
const CRAWL_HARD_CAP_MS = 65_000;
const CRAWL_POLL_INTERVAL_MS = 2_000;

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

function isValidUrl(value: string): boolean {
  if (!value) return false;
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function formatSize(chars: number): string {
  if (chars >= 1000) return `${(chars / 1000).toFixed(1)}k chars`;
  return `${chars} chars`;
}

function unconfigured(name: string): ToolResult {
  return {
    ok: false,
    summary: `${name} unavailable — no Firecrawl API key configured`,
    text: `${name} failed: FIRECRAWL_API_KEY is not configured on the server, so this tool is unavailable.`,
    data: null,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scrapeRun(args: Record<string, unknown>): Promise<ToolResult> {
  if (!FIRECRAWL_API_KEY) return unconfigured("web_scrape");

  const url = typeof args.url === "string" ? args.url.trim() : "";
  if (!isValidUrl(url)) {
    return {
      ok: false,
      summary: "web_scrape failed — invalid url",
      text: "web_scrape failed: the 'url' argument must be a valid absolute http(s) URL.",
      data: null,
    };
  }

  const maxChars = clampInt(args.max_chars, 500, 100_000, 8000);

  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true }),
      signal: AbortSignal.timeout(SCRAPE_TIMEOUT_MS),
    });

    if (!res.ok) {
      const bodyText = await safeReadText(res);
      const hint = res.status === 401 ? " The Firecrawl API key is invalid." : "";
      return {
        ok: false,
        summary: `web_scrape failed — ${res.status} ${res.statusText}`,
        text: `web_scrape failed: ${res.status} ${res.statusText} from Firecrawl${bodyText ? ` — ${bodyText}` : ""}.${hint}`,
        data: null,
      };
    }

    const json = (await res.json()) as FirecrawlScrapeResponse;
    const markdown = json.data?.markdown ?? "";
    if (!markdown) {
      return {
        ok: false,
        summary: `Scraped ${url} — no content returned`,
        text: `web_scrape failed: Firecrawl returned no markdown content for ${url}.`,
        data: json.data ?? null,
      };
    }

    const text = truncate(markdown, maxChars);

    return {
      ok: true,
      summary: `Scraped ${url} — ${formatSize(text.length)}`,
      text,
      data: json.data,
    };
  } catch (err) {
    return {
      ok: false,
      summary: "web_scrape failed — request error",
      text: `web_scrape failed: ${errMessage(err)}`,
      data: null,
    };
  }
}

async function crawlRun(args: Record<string, unknown>): Promise<ToolResult> {
  if (!FIRECRAWL_API_KEY) return unconfigured("web_crawl");

  const url = typeof args.url === "string" ? args.url.trim() : "";
  if (!isValidUrl(url)) {
    return {
      ok: false,
      summary: "web_crawl failed — invalid url",
      text: "web_crawl failed: the 'url' argument must be a valid absolute http(s) URL.",
      data: null,
    };
  }

  const limit = clampInt(args.limit, 1, 20, 5);
  const maxChars = clampInt(args.max_chars, 500, 200_000, 12000);
  const deadline = Date.now() + CRAWL_HARD_CAP_MS;

  try {
    const startRes = await fetch("https://api.firecrawl.dev/v2/crawl", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({
        url,
        limit,
        scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
      }),
      signal: AbortSignal.timeout(CRAWL_REQUEST_TIMEOUT_MS),
    });

    if (!startRes.ok) {
      const bodyText = await safeReadText(startRes);
      const hint = startRes.status === 401 ? " The Firecrawl API key is invalid." : "";
      return {
        ok: false,
        summary: `web_crawl failed to start — ${startRes.status} ${startRes.statusText}`,
        text: `web_crawl failed: ${startRes.status} ${startRes.statusText} from Firecrawl${bodyText ? ` — ${bodyText}` : ""}.${hint}`,
        data: null,
      };
    }

    const startJson = (await startRes.json()) as FirecrawlCrawlStartResponse;
    const id = startJson.id;
    if (!id) {
      return {
        ok: false,
        summary: "web_crawl failed — no crawl id returned",
        text: "web_crawl failed: Firecrawl did not return a crawl id to poll.",
        data: null,
      };
    }

    let last: FirecrawlCrawlStatusResponse | null = null;
    while (Date.now() < deadline) {
      const statusRes = await fetch(`https://api.firecrawl.dev/v2/crawl/${id}`, {
        headers: { Authorization: `Bearer ${FIRECRAWL_API_KEY}` },
        signal: AbortSignal.timeout(CRAWL_REQUEST_TIMEOUT_MS),
      });

      if (!statusRes.ok) {
        const bodyText = await safeReadText(statusRes);
        return {
          ok: false,
          summary: `web_crawl failed while polling — ${statusRes.status}`,
          text: `web_crawl failed: polling Firecrawl returned ${statusRes.status} ${statusRes.statusText}${bodyText ? ` — ${bodyText}` : ""}.`,
          data: null,
        };
      }

      last = (await statusRes.json()) as FirecrawlCrawlStatusResponse;
      if (last.status === "completed" || last.status === "failed") break;

      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await sleep(Math.min(CRAWL_POLL_INTERVAL_MS, remaining));
    }

    if (!last) {
      return {
        ok: false,
        summary: "web_crawl timed out — no status received",
        text: "web_crawl failed: timed out before receiving any status from Firecrawl.",
        data: null,
      };
    }

    const pages = Array.isArray(last.data) ? last.data : [];
    const timedOut = last.status !== "completed";

    const lines: string[] = [];
    pages.forEach((p, i) => {
      const pageUrl = p.metadata?.url ?? p.metadata?.sourceURL ?? "";
      const title = p.metadata?.title ?? "Untitled";
      lines.push(`${i + 1}. ${title} — ${pageUrl}`);
      if (p.markdown) lines.push(p.markdown);
      lines.push("");
    });

    let text = lines.join("\n").trim() || "No pages crawled.";
    if (timedOut) {
      text = `[Partial result — crawl did not finish within ${CRAWL_HARD_CAP_MS / 1000}s; ${pages.length} of ${last.total ?? "?"} pages returned]\n\n${text}`;
    }
    text = truncate(text, maxChars);

    const ok = last.status === "failed" ? pages.length > 0 : true;

    return {
      ok,
      summary: timedOut
        ? `Crawled ${url} — partial, ${pages.length} page${pages.length === 1 ? "" : "s"} (timed out)`
        : `Crawled ${url} — ${pages.length} page${pages.length === 1 ? "" : "s"}`,
      text,
      data: { id, status: last.status, total: last.total, completed: last.completed, pages },
    };
  } catch (err) {
    return {
      ok: false,
      summary: "web_crawl failed — request error",
      text: `web_crawl failed: ${errMessage(err)}`,
      data: null,
    };
  }
}

export const webScrapeTool: ToolDef = {
  name: TOOL_NAMES.webScrape,
  description: "Scrape a single web page and return its main content as clean markdown.",
  parameters: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The absolute URL of the page to scrape.",
      },
      max_chars: {
        type: "integer",
        default: 8000,
        description: "Maximum characters of markdown to return.",
      },
    },
    required: ["url"],
  },
  requiresEnv: "FIRECRAWL_API_KEY",
  available: Boolean(FIRECRAWL_API_KEY),
  run: scrapeRun,
};

export const webCrawlTool: ToolDef = {
  name: TOOL_NAMES.webCrawl,
  description:
    "Crawl a website starting at a URL, following internal links up to a page limit, and return markdown for each page found.",
  parameters: {
    type: "object",
    properties: {
      url: {
        type: "string",
        description: "The starting URL to crawl.",
      },
      limit: {
        type: "integer",
        minimum: 1,
        maximum: 20,
        default: 5,
        description: "Maximum number of pages to crawl.",
      },
      max_chars: {
        type: "integer",
        default: 12000,
        description: "Maximum characters of combined markdown to return.",
      },
    },
    required: ["url"],
  },
  requiresEnv: "FIRECRAWL_API_KEY",
  available: Boolean(FIRECRAWL_API_KEY),
  run: crawlRun,
};
