import type { ProposedRequest } from "@/lib/types";
import { buildRequest } from "../request";
import { retriever } from "../retrieval";
import type { ChatEngine, ChatTurnInput } from "./contract";

const CREATE_INTENT = /\b(create|add|new|post|register|place|make|update)\b/i;
const READ_INTENT = /\b(get|list|show|fetch|find|read|retrieve)\b/i;
const DELETE_INTENT = /\b(delete|remove|destroy)\b/i;

interface Reply {
  text: string;
  request?: ProposedRequest;
}

/**
 * Decide what the assistant "says" and, when the message is actionable, which
 * concrete request it proposes — grounded in the retrieved endpoints.
 */
function composeReply({ text: userText, endpoints, references, context }: ChatTurnInput): Reply {
  if (endpoints.length === 0) {
    return {
      text: "Load an OpenAPI spec first — then I can ground my answers in its endpoints and propose concrete requests."
    };
  }

  // Explicit references win; otherwise fall back to keyword retrieval on the text.
  const relevant =
    references && references.length > 0
      ? references
      : retriever.retrieve(userText, endpoints).map((r) => r.endpoint);
  const top = relevant[0];

  if (DELETE_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "DELETE") ?? top;
    return {
      text: `\`${target.method} ${target.path}\`${
        target.summary ? ` — ${target.summary.toLowerCase()}` : ""
      }. This one's destructive, so double-check it before you **Confirm & run**.`,
      request: buildRequest(target, context)
    };
  }

  if (CREATE_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "POST" || e.method === "PUT") ?? top;
    return {
      text: `You can do that with \`${target.method} ${target.path}\`${
        target.summary ? ` — ${target.summary.toLowerCase()}` : ""
      }. I've drafted a request below. Review it and hit **Confirm & run** when you're ready — I won't send anything on my own.`,
      request: buildRequest(target, context)
    };
  }

  if (READ_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "GET") ?? top;
    return {
      text: `\`${target.method} ${target.path}\`${
        target.summary ? ` ${target.summary.toLowerCase()}.` : "."
      } Here's a ready-to-run request — confirm it to execute.`,
      request: buildRequest(target, context)
    };
  }

  // No clear action — explain, don't propose.
  return {
    text: `The most relevant endpoint looks like \`${top.method} ${top.path}\`${
      top.summary ? ` (${top.summary})` : ""
    }. Tell me what you'd like to do with it — e.g. "create one" or "list them" — and I'll draft the exact request.`
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Reveal text in small chunks to mimic token streaming. */
function chunk(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [text];
}

export const mockChatEngine: ChatEngine = {
  async *sendTurn(input) {
    const reply = composeReply(input);
    for (const piece of chunk(reply.text)) {
      await delay(18 + Math.random() * 40);
      yield { type: "text", delta: piece };
    }
    if (reply.request) {
      yield { type: "request", request: reply.request };
    }
  }
};
