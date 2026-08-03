import type { ChatError, ProposedRequest } from "@/lib/types";
import type { ChatEngine, TurnEvent } from "./contract";

/** Events the `/api/chat` SSE stream emits (mirrors the route). */
type ServerEvent =
  | { type: "text"; delta: string }
  | { type: "request"; request: ProposedRequest; toolCallId: string }
  | { type: "reasoning"; lookup: string }
  | { type: "usage"; inputTokens: number; outputTokens: number }
  | { type: "error"; message: string; detail?: string; source?: ChatError["source"] };

/** Real chat engine: POST the turn to `/api/chat` and stream events back. */
export const httpChatEngine: ChatEngine = {
  async *sendTurn(input) {
    let response: Response;
    try {
      response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: input.text,
          endpoints: input.endpoints,
          schemas: input.schemas,
          references: input.references ?? [],
          schemaReferences: input.schemaReferences ?? [],
          context: input.context,
          history: input.history,
          config: input.config
        })
      });
    } catch (err) {
      yield {
        type: "error",
        error: {
          message: "Couldn't reach the model service.",
          detail: err instanceof Error ? (err.stack ?? err.message) : String(err),
          source: "network"
        }
      };
      return;
    }

    if (!response.ok || !response.body) {
      yield { type: "error", error: await errorFromResponse(response) };
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary: number;
      // biome-ignore lint/suspicious/noAssignInExpressions: standard SSE frame splitting
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, boundary).trim();
        buffer = buffer.slice(boundary + 2);
        const event = parseFrame(frame);
        if (event) yield toTurnEvent(event);
      }
    }
  }
};

function parseFrame(frame: string): ServerEvent | null {
  if (!frame.startsWith("data:")) return null;
  const json = frame.slice(5).trim();
  if (!json) return null;
  try {
    return JSON.parse(json) as ServerEvent;
  } catch {
    return null;
  }
}

function toTurnEvent(event: ServerEvent): TurnEvent {
  switch (event.type) {
    case "text":
      return { type: "text", delta: event.delta };
    case "request":
      return { type: "request", request: event.request, toolCallId: event.toolCallId };
    case "reasoning":
      return { type: "reasoning", lookup: event.lookup };
    case "usage":
      return { type: "usage", inputTokens: event.inputTokens, outputTokens: event.outputTokens };
    default:
      return {
        type: "error",
        error: { message: event.message, detail: event.detail, source: event.source }
      };
  }
}

/** Turn a non-OK /api/chat response into a rich error (status + any body). */
async function errorFromResponse(response: Response): Promise<ChatError> {
  let body = "";
  let message = "The model service returned an error.";
  try {
    body = await response.text();
    const data = JSON.parse(body) as { error?: string };
    if (typeof data.error === "string") message = data.error;
  } catch {
    // not JSON — keep the raw text as detail
  }
  return {
    message,
    detail: `HTTP ${response.status} ${response.statusText}${body ? `\n\n${body}` : ""}`,
    source: "provider"
  };
}
