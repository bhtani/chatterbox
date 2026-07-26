import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import type { ChatMessage, ChatRequest, StreamEvent, ToolCall, Usage } from "@/lib/types";
import {
  chatStream,
  listModels,
  parseToolCallArguments,
  type OllamaChatMessage,
} from "@/lib/ollama";
import { estimateTokens } from "@/lib/tokens";
import { MAX_TOOL_ROUNDS } from "@/lib/config";
import { getAvailableTools, runTool, toOllamaTools } from "@/lib/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toWireMessages(messages: ChatMessage[], systemPrompt?: string): OllamaChatMessage[] {
  const wire: OllamaChatMessage[] = [];
  if (systemPrompt) {
    wire.push({ role: "system", content: systemPrompt });
  }
  for (const m of messages) {
    const wm: OllamaChatMessage = { role: m.role, content: m.content };
    if (m.thinking) wm.thinking = m.thinking;
    if (m.toolCalls && m.toolCalls.length > 0) {
      wm.tool_calls = m.toolCalls.map((c) => ({
        function: { name: c.name, arguments: c.arguments },
      }));
    }
    if (m.role === "tool" && m.toolName) wm.tool_name = m.toolName;
    wire.push(wm);
  }
  return wire;
}

function toWireToolCall(c: ToolCall) {
  return { function: { name: c.name, arguments: c.arguments } };
}

export async function POST(request: NextRequest) {
  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: StreamEvent) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed by the runtime
        }
      };

      request.signal.addEventListener("abort", close);

      try {
        const body = (await request.json()) as ChatRequest;
        const {
          model,
          messages,
          systemPrompt,
          temperature,
          topP,
          numCtx,
          toolsEnabled = [],
          think,
        } = body;

        // Always resolved, not just when tools are on: `usage.contextLength` drives
        // the client's context-fill meter and must be right for tool-less models too.
        let toolsAvailableForModel = false;
        let contextLength = numCtx ?? 8192;

        try {
          const models = await listModels();
          const info = models.find((m) => m.name === model);
          toolsAvailableForModel = !!info?.supportsTools;
          if (info) contextLength = numCtx ?? info.contextLength;
        } catch {
          toolsAvailableForModel = false;
        }

        const availableToolNames = new Set(getAvailableTools().map((t) => t.name));
        const requestedTools = toolsEnabled.filter((n) => availableToolNames.has(n));

        const wireMessages = toWireMessages(messages, systemPrompt);
        const producedMessages: ChatMessage[] = [];

        let promptTokensTotal = 0;
        let completionTokensTotal = 0;
        let havePromptCount = false;
        let haveCompletionCount = false;

        let toolsActive = toolsAvailableForModel && requestedTools.length > 0;
        let round = 0;

        while (true) {
          if (request.signal.aborted) return;

          const tools = toolsActive ? toOllamaTools(requestedTools) : undefined;

          let assistantContent = "";
          let assistantThinking = "";
          let assistantToolCalls: ToolCall[] = [];
          // Ollama streams tool calls one-per-chunk, each tagged with the call's
          // `function.index` — not as a single combined array. Accumulate by
          // index and assign our own ids only once, after the stream ends, so
          // ids can never collide or duplicate regardless of chunk order.
          const toolCallsByIndex = new Map<number, { name: string; arguments: unknown }>();

          for await (const chunk of chatStream(
            {
              model,
              messages: wireMessages,
              tools,
              think,
              options: { temperature, top_p: topP, num_ctx: numCtx },
            },
            request.signal
          )) {
            if (request.signal.aborted) return;

            const msg = chunk.message;
            if (msg?.content) {
              assistantContent += msg.content;
              send({ type: "token", text: msg.content });
            }
            if (msg?.thinking) {
              assistantThinking += msg.thinking;
              send({ type: "thinking", text: msg.thinking });
            }
            // Ollama emits tool_calls wherever it likes — a mid-stream chunk
            // with done=false, the final done=true chunk, or one chunk per
            // call — so accumulate on every occurrence, keyed by index.
            if (msg?.tool_calls && msg.tool_calls.length > 0) {
              msg.tool_calls.forEach((tc, arrIdx) => {
                const index = tc.function.index ?? arrIdx;
                const existing = toolCallsByIndex.get(index);
                toolCallsByIndex.set(index, {
                  name: tc.function.name || existing?.name || "",
                  arguments: tc.function.arguments ?? existing?.arguments ?? {},
                });
              });
            }
            if (chunk.done) {
              if (typeof chunk.prompt_eval_count === "number") {
                promptTokensTotal += chunk.prompt_eval_count;
                havePromptCount = true;
              }
              if (typeof chunk.eval_count === "number") {
                completionTokensTotal += chunk.eval_count;
                haveCompletionCount = true;
              }
            }
          }

          assistantToolCalls = Array.from(toolCallsByIndex.entries())
            .sort(([a], [b]) => a - b)
            .map(([, tc], i) => ({
              id: `call_${round}_${i}`,
              name: tc.name,
              arguments: parseToolCallArguments(tc.arguments),
            }));

          const assistantMessage: ChatMessage = {
            id: randomUUID(),
            role: "assistant",
            content: assistantContent,
            thinking: assistantThinking || undefined,
            toolCalls: assistantToolCalls.length > 0 ? assistantToolCalls : undefined,
            createdAt: Date.now(),
            model,
          };
          producedMessages.push(assistantMessage);
          wireMessages.push({
            role: "assistant",
            content: assistantContent,
            thinking: assistantThinking || undefined,
            tool_calls:
              assistantToolCalls.length > 0
                ? assistantToolCalls.map(toWireToolCall)
                : undefined,
          });

          if (assistantToolCalls.length === 0) {
            break;
          }

          for (const call of assistantToolCalls) {
            send({ type: "tool_call", call });
          }

          if (round >= MAX_TOOL_ROUNDS) {
            for (const call of assistantToolCalls) {
              const summary = `Tool round limit (${MAX_TOOL_ROUNDS}) reached; skipped.`;
              const text = `Tool round limit (${MAX_TOOL_ROUNDS}) reached; this call was not executed.`;
              send({ type: "tool_result", callId: call.id, name: call.name, ok: false, summary, data: null });
              const toolMessage: ChatMessage = {
                id: randomUUID(),
                role: "tool",
                content: text,
                toolCallId: call.id,
                toolName: call.name,
                toolResult: { ok: false, summary, data: null },
                createdAt: Date.now(),
                model,
              };
              producedMessages.push(toolMessage);
              wireMessages.push({ role: "tool", content: text, tool_name: call.name });
            }
            toolsActive = false;
            round += 1;
            continue;
          }

          const results = await Promise.all(
            assistantToolCalls.map((call) => runTool(call.name, call.arguments))
          );

          assistantToolCalls.forEach((call, idx) => {
            const result = results[idx];
            send({
              type: "tool_result",
              callId: call.id,
              name: call.name,
              ok: result.ok,
              summary: result.summary,
              data: result.data,
            });
            const toolMessage: ChatMessage = {
              id: randomUUID(),
              role: "tool",
              content: result.text,
              toolCallId: call.id,
              toolName: call.name,
              toolResult: { ok: result.ok, summary: result.summary, data: result.data },
              createdAt: Date.now(),
              model,
            };
            producedMessages.push(toolMessage);
            wireMessages.push({ role: "tool", content: result.text, tool_name: call.name });
          });

          round += 1;
        }

        const promptTokens = havePromptCount
          ? promptTokensTotal
          : estimateTokens(wireMessages.map((m) => m.content).join(" "));
        const completionTokens = haveCompletionCount
          ? completionTokensTotal
          : estimateTokens(producedMessages.map((m) => m.content).join(" "));

        const usage: Usage = {
          promptTokens,
          completionTokens,
          totalTokens: promptTokens + completionTokens,
          contextLength,
        };

        send({ type: "done", messages: producedMessages, usage });
        close();
      } catch (err) {
        if (!request.signal.aborted) {
          send({ type: "error", message: err instanceof Error ? err.message : String(err) });
        }
        close();
      }
    },
    cancel() {
      closed = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
