import type { HttpMethod } from "./http";

/**
 * A concrete HTTP call the model proposes via the `proposeRequest` tool. The
 * model can only *suggest* this; nothing fires until the user confirms.
 */
export interface ProposedRequest {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  /** Short natural-language rationale from the assistant. */
  rationale?: string;
}

/** The outcome of actually executing a proposed request (mocked for now). */
export interface ExecuteResult {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: unknown;
  /** Round-trip latency in milliseconds. */
  durationMs: number;
  /** Response body size in bytes. */
  sizeBytes: number;
  /** Estimated tokens the response body would cost as context. */
  responseTokens: number;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  /** Present when the assistant proposed a request in this turn. */
  request?: ProposedRequest;
  /** Populated once the user confirms and the (mock) request runs. */
  result?: ExecuteResult;
  /** True while this assistant message is still streaming in. */
  streaming?: boolean;
}
