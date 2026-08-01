/**
 * Mock chat + execution — stands in for `app/api/chat` (streaming + the
 * `proposeRequest` tool) and `app/api/execute` until the backend pass.
 *
 * The important behaviours to preview:
 *  - the assistant reply *streams* token-by-token
 *  - the model can only *propose* a request; it never fires one
 *  - execution happens separately, only after the user confirms
 */

import { estimateTokens } from "../metrics";
import type { Endpoint, ExecuteResult, ProposedRequest } from "../types";

const FALLBACK_BASE_URL = "https://petstore3.swagger.io/api/v3";

interface MockReply {
  text: string;
  request?: ProposedRequest;
}

/** Reusable auth for the target API, configured via the API-auth popover. */
export interface TargetAuth {
  name: string;
  value: string;
}

const CREATE_INTENT = /\b(create|add|new|post|register|place|make|update)\b/i;
const READ_INTENT = /\b(get|list|show|fetch|find|read|retrieve)\b/i;
const DELETE_INTENT = /\b(delete|remove|destroy)\b/i;

/**
 * Decide what the assistant "says" and, when the message is actionable, which
 * concrete request it proposes — grounded in the loaded endpoints.
 */
export function buildMockReply(
  userText: string,
  endpoints: Endpoint[],
  baseUrl: string,
  auth?: TargetAuth
): MockReply {
  if (endpoints.length === 0) {
    return {
      text: "Load an OpenAPI spec first — then I can ground my answers in its endpoints and propose concrete requests."
    };
  }

  const relevant = rankEndpoints(userText, endpoints);
  const top = relevant[0];

  if (DELETE_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "DELETE") ?? top;
    return {
      text: `\`${target.method} ${target.path}\`${
        target.summary ? ` — ${target.summary.toLowerCase()}` : ""
      }. This one's destructive, so double-check it before you **Confirm & run**.`,
      request: proposeRequest(target, baseUrl, auth)
    };
  }

  if (CREATE_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "POST" || e.method === "PUT") ?? top;
    return {
      text: `You can do that with \`${target.method} ${target.path}\`${
        target.summary ? ` — ${target.summary.toLowerCase()}` : ""
      }. I've drafted a request below. Review it and hit **Confirm & run** when you're ready — I won't send anything on my own.`,
      request: proposeRequest(target, baseUrl, auth)
    };
  }

  if (READ_INTENT.test(userText)) {
    const target = relevant.find((e) => e.method === "GET") ?? top;
    return {
      text: `\`${target.method} ${target.path}\`${
        target.summary ? ` ${target.summary.toLowerCase()}.` : "."
      } Here's a ready-to-run request — confirm it to execute.`,
      request: proposeRequest(target, baseUrl, auth)
    };
  }

  // No clear action — explain, don't propose.
  return {
    text: `The most relevant endpoint looks like \`${top.method} ${top.path}\`${
      top.summary ? ` (${top.summary})` : ""
    }. Tell me what you'd like to do with it — e.g. "create one" or "list them" — and I'll draft the exact request.`
  };
}

/** Crude keyword scoring — the seam the pgvector/embedding retrieval replaces. */
function rankEndpoints(userText: string, endpoints: Endpoint[]): Endpoint[] {
  const terms = userText.toLowerCase().match(/[a-z]+/g) ?? [];
  const scored = endpoints.map((endpoint) => {
    const haystack = `${endpoint.path} ${endpoint.tag} ${endpoint.summary ?? ""}`.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (term.length < 3) continue;
      if (haystack.includes(term)) score += 1;
    }
    return { endpoint, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.endpoint);
}

function proposeRequest(endpoint: Endpoint, baseUrl: string, auth?: TargetAuth): ProposedRequest {
  // Fill path params with a placeholder id so the URL is concrete.
  const path = endpoint.path.replace(/\{(\w+)\}/g, (_match, name: string) =>
    name.toLowerCase().includes("name") ? "ada" : "7"
  );

  const headers: Record<string, string> = { Accept: "application/json" };
  if (endpoint.exampleBody !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  // Pre-fill the reusable target-API auth header when the user configured one.
  if (auth?.value.trim()) {
    headers[auth.name.trim() || "Authorization"] = auth.value;
  }

  const base = (baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "");
  return {
    method: endpoint.method,
    url: `${base}${path}`,
    headers,
    body: endpoint.exampleBody,
    rationale: endpoint.summary
  };
}

/**
 * Reveal `text` in small chunks to mimic token streaming. Consumers update the
 * assistant message on each yield.
 */
export async function* streamText(text: string): AsyncGenerator<string> {
  const chunks = text.match(/\S+\s*/g) ?? [text];
  for (const chunk of chunks) {
    await delay(18 + Math.random() * 40);
    yield chunk;
  }
}

/**
 * The ONLY place a (mock) request "fires" — the analogue of `app/api/execute`.
 * In the real app this is where SSRF guards, timeouts, and size caps live.
 */
export async function runMockExecute(request: ProposedRequest): Promise<ExecuteResult> {
  const started = Date.now();
  await delay(500 + Math.random() * 400);

  const created = request.method === "POST";
  const body =
    request.method === "DELETE"
      ? null
      : (request.body ?? { id: 7, ok: true, echoedFrom: request.url });
  const serialized = body === null ? "" : JSON.stringify(body);

  return {
    status: created ? 201 : 200,
    statusText: created ? "Created" : "OK",
    headers: {
      "content-type": "application/json",
      "x-specthread-mock": "true"
    },
    body,
    durationMs: Date.now() - started,
    sizeBytes: new TextEncoder().encode(serialized).length,
    responseTokens: estimateTokens(serialized)
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
