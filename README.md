# Chatterbox

Local chat UI for your Ollama models. Chat completion, context compaction, and web tools (Tavily search, Firecrawl scrape/crawl). Model list is re-fetched from Ollama on every start.

## Setup

1. Copy the env file and fill in your keys:
   ```bash
   cp .env.example .env.local
   ```
   - `OLLAMA_HOST` — defaults to `http://192.168.122.1:11434`
   - `TAVILY_API_KEY` — enables the `web_search` tool
   - `FIRECRAWL_API_KEY` — enables the `web_scrape` and `web_crawl` tools

   Tools with no key are greyed out in the UI automatically.

2. Install and run:
   ```bash
   npm install
   npm run dev
   ```
   Open http://localhost:3000.

## How it works

- **Models** — `GET /api/models` reads Ollama `/api/tags` on every load; embedding models are hidden from the picker. Capability chips (tools / thinking / vision) come straight from Ollama. Only tool-capable models can use web search.
- **Chat** — `POST /api/chat` streams Server-Sent Events. Runs an agentic tool loop: the model can call `web_search`, `web_scrape`, `web_crawl`; the server executes them and feeds results back, capped at `MAX_TOOL_ROUNDS` rounds.
- **Compaction** — `POST /api/compact` summarizes older turns with the same model and keeps the last few intact, so a long chat fits back inside the context window. The context meter turns amber past 75% and red past 90%.
- **Storage** — the conversation lives in `sessionStorage` only. Close the tab and it's gone; nothing is written to disk or a database.

## Config knobs (`.env.local`)

| var | default | meaning |
|---|---|---|
| `OLLAMA_HOST` | `http://192.168.122.1:11434` | Ollama server, no trailing slash |
| `MAX_TOOL_ROUNDS` | `5` | max tool-call rounds per turn |
| `COMPACT_THRESHOLD` | `0.75` | context fill fraction that flags "compact" |

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4. No database.
