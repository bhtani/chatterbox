/**
 * Tool registry. This is the only module other agents (chat route, UI)
 * should import from — individual tool implementations stay internal.
 */
import type { ToolResult } from "@/lib/types";
import { webSearchTool } from "./tavily";
import { webScrapeTool, webCrawlTool } from "./firecrawl";

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema for function parameters. */
  parameters: Record<string, unknown>;
  /** Name of the env var this tool needs, e.g. "TAVILY_API_KEY". */
  requiresEnv: string;
  /** False when that env var is missing. */
  available: boolean;
  run(args: Record<string, unknown>): Promise<ToolResult>;
}

export const TOOLS: ToolDef[] = [webSearchTool, webScrapeTool, webCrawlTool];

export function getAvailableTools(): ToolDef[] {
  return TOOLS.filter((tool) => tool.available);
}

/**
 * Ollama tool format for a chat request. Filters to names that were both
 * requested by the caller AND currently available (API key present).
 */
export function toOllamaTools(names: string[]): unknown[] {
  const requested = new Set(names);
  return TOOLS.filter((tool) => tool.available && requested.has(tool.name)).map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

/** Never throws — returns { ok:false, ... } on any failure, including unknown tool name. */
export async function runTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  try {
    const tool = TOOLS.find((t) => t.name === name);
    if (!tool) {
      return {
        ok: false,
        summary: `Unknown tool "${name}"`,
        text: `Tool "${name}" does not exist. Available tools: ${TOOLS.map((t) => t.name).join(", ")}.`,
        data: null,
      };
    }
    if (!tool.available) {
      return {
        ok: false,
        summary: `${tool.name} unavailable — missing ${tool.requiresEnv}`,
        text: `${tool.name} failed: the server is missing the ${tool.requiresEnv} environment variable, so this tool is not configured.`,
        data: null,
      };
    }
    return await tool.run(args ?? {});
  } catch (err) {
    return {
      ok: false,
      summary: `${name} failed unexpectedly`,
      text: `${name} failed: unexpected error — ${err instanceof Error ? err.message : String(err)}`,
      data: null,
    };
  }
}
