export interface ConversationMetrics {
  messageCount: number;
  userMessages: number;
  assistantMessages: number;

  promptTokens: number;

  completionTokens: number;
  totalTokens: number;

  proposedRequests: number;

  executedRequests: number;

  avgLatencyMs: number | null;

  lastLatencyMs: number | null;

  totalResponseBytes: number;
}
