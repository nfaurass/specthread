import type { Endpoint, ProposedRequest } from "@/lib/types";
import type { RequestContext } from "../context";

/** One increment of a streamed assistant turn. */
export type TurnEvent =
  | { type: "text"; delta: string }
  | { type: "request"; request: ProposedRequest }
  | { type: "error"; message: string };

export interface ChatTurnInput {
  text: string;
  endpoints: Endpoint[];
  /** Endpoints the user explicitly referenced, in order — grounding for the reply. */
  references?: Endpoint[];
  context: RequestContext;
}

/**
 * The assistant. `sendTurn` streams the reply as events; a real backend maps
 * this directly onto an SSE response (text deltas, then a tool call).
 */
export interface ChatEngine {
  sendTurn(input: ChatTurnInput): AsyncIterable<TurnEvent>;
}
