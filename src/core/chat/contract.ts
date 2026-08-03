import type { ChatError, ChatMessage, Endpoint, ProposedRequest, SchemaInfo } from "@/lib/types";
import type { ChatConfig, RequestContext } from "../context";

/** One increment of a streamed assistant turn. */
export type TurnEvent =
  | { type: "text"; delta: string }
  | { type: "request"; request: ProposedRequest; toolCallId: string }
  | { type: "reasoning"; lookup: string }
  | { type: "usage"; inputTokens: number; outputTokens: number }
  | { type: "error"; error: ChatError };

export interface ChatTurnInput {
  text: string;
  endpoints: Endpoint[];
  /** All named schemas in the spec — for on-demand lookup via getSchemaDetails. */
  schemas: SchemaInfo[];
  /** Endpoints the user explicitly referenced, in order — grounding for the reply. */
  references?: Endpoint[];
  /** Schemas the user explicitly referenced, in order — grounding for the reply. */
  schemaReferences?: SchemaInfo[];
  context: RequestContext;
  /** Prior conversation, for multi-turn context. */
  history: ChatMessage[];
  /** The active model + provider + generation settings. */
  config: ChatConfig;
}

/**
 * The assistant. `sendTurn` streams the reply as events, mapping 1:1 onto the
 * `/api/chat` SSE response (text deltas, an optional proposed request, usage).
 */
export interface ChatEngine {
  sendTurn(input: ChatTurnInput): AsyncIterable<TurnEvent>;
}
