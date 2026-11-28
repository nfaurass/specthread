import type { ChatError, ChatMessage, Endpoint, ProposedRequest, SchemaInfo } from "@/lib/types";
import type { ChatConfig, RequestContext } from "../context";

export type TurnEvent =
  | { type: "text"; delta: string }
  | { type: "request"; request: ProposedRequest; toolCallId: string }
  | { type: "reasoning"; lookup: string }
  | { type: "usage"; inputTokens: number; outputTokens: number }
  | { type: "error"; error: ChatError };

export interface ChatTurnInput {
  text: string;
  endpoints: Endpoint[];

  schemas: SchemaInfo[];

  references?: Endpoint[];

  schemaReferences?: SchemaInfo[];
  context: RequestContext;

  history: ChatMessage[];

  config: ChatConfig;
}

export interface ChatEngine {
  sendTurn(input: ChatTurnInput): AsyncIterable<TurnEvent>;
}
