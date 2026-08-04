import type { ChatMessage, ConversationMetrics } from "./types";

/**
 * Rough token estimate (~4 chars/token). Not exact — good enough for a live
 * counter until a real tokenizer runs server-side.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

/** Derive conversation-wide metrics from the message list. Pure + memo-friendly. */
export function computeConversationMetrics(messages: ChatMessage[]): ConversationMetrics {
  let userMessages = 0;
  let assistantMessages = 0;
  let estPromptTokens = 0;
  let estCompletionTokens = 0;
  let realPromptTokens = 0;
  let realCompletionTokens = 0;
  let hasRealUsage = false;
  let proposedRequests = 0;
  let executedRequests = 0;
  let totalResponseBytes = 0;
  const latencies: number[] = [];

  for (const m of messages) {
    if (m.role === "user") {
      userMessages += 1;
      estPromptTokens += estimateTokens(m.text);
    } else {
      assistantMessages += 1;
      for (const part of m.parts ?? []) {
        if (part.type === "text") {
          estCompletionTokens += estimateTokens(part.text);
          continue;
        }
        // Lookups are a UI affordance, not a proposed request — don't count them.
        if (part.type === "lookups") continue;
        proposedRequests += 1;
        if (part.result) {
          executedRequests += 1;
          totalResponseBytes += part.result.sizeBytes;
          latencies.push(part.result.durationMs);
        }
      }
    }
    if (m.usage) {
      hasRealUsage = true;
      realPromptTokens += m.usage.inputTokens;
      realCompletionTokens += m.usage.outputTokens;
    }
  }

  // Prefer real provider usage (what you're actually billed) once available.
  const promptTokens = hasRealUsage ? realPromptTokens : estPromptTokens;
  const completionTokens = hasRealUsage ? realCompletionTokens : estCompletionTokens;

  const avgLatencyMs = latencies.length
    ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
    : null;

  return {
    messageCount: messages.length,
    userMessages,
    assistantMessages,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    proposedRequests,
    executedRequests,
    avgLatencyMs,
    lastLatencyMs: latencies.at(-1) ?? null,
    totalResponseBytes
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** Compact token display, e.g. 1234 → "1.2k". */
export function formatCount(n: number): string {
  if (n < 1000) return `${n}`;
  return `${(n / 1000).toFixed(1)}k`;
}
