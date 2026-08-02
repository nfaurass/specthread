import type { HttpMethod, Parameter } from "./http";

/** Structured source for rebuilding a request's `url` from editable param values. */
export interface RequestTarget {
  /** Origin + base path the operation lives under, e.g. `https://host/api/v3`. */
  baseUrl: string;
  /** Raw path template with `{param}` slots, e.g. `/pets/{petId}`. */
  pathTemplate: string;
}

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
  /** The spec's declared parameters for this operation, shown so nothing is hidden. */
  parameters?: Parameter[];
  /** Lets the Params editor rebuild `url` from values; dropped after a raw URL edit. */
  target?: RequestTarget;
  /** Current per-parameter values, keyed `${location}:${name}`. */
  paramValues?: Record<string, string>;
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
  /** Set when the turn failed (e.g. a provider API error) so the UI can show it. */
  error?: string;
  /** Real token usage for the turn, reported by the provider. */
  usage?: { inputTokens: number; outputTokens: number };
  /** The provider's tool-call id for a proposed request — replayed into history. */
  toolCallId?: string;
  /** Behind-the-scenes narration + schema lookups, shown in a collapsed "Thinking" panel. */
  reasoning?: string;
}
