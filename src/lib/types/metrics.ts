/** Rolled-up metrics for the whole conversation, shown in the chat metrics bar. */
export interface ConversationMetrics {
  messageCount: number;
  userMessages: number;
  assistantMessages: number;
  /** Estimated tokens across all user messages. */
  promptTokens: number;
  /** Estimated tokens across all assistant messages. */
  completionTokens: number;
  totalTokens: number;
  /** Requests the model proposed. */
  proposedRequests: number;
  /** Requests the user confirmed and ran. */
  executedRequests: number;
  /** Mean latency across executed requests, or null when none have run. */
  avgLatencyMs: number | null;
  /** Latency of the most recent executed request. */
  lastLatencyMs: number | null;
  /** Total bytes read back across executed requests. */
  totalResponseBytes: number;
}
