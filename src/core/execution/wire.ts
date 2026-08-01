import { estimateTokens } from "@/lib/metrics";
import type { ExecuteResult, ProposedRequest } from "@/lib/types";

/**
 * Isomorphic helpers shared by the browser executor and the `/api/execute`
 * proxy, so request serialization and response shaping live in one place.
 */

export function serializeBody(request: ProposedRequest): string | undefined {
  if (request.body === undefined || request.method === "GET" || request.method === "HEAD") {
    return undefined;
  }
  return typeof request.body === "string" ? request.body : JSON.stringify(request.body);
}

/** Read a response body as text, stopping once `maxBytes` is exceeded. */
export async function readCappedText(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return res.text();

  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(mergeChunks(chunks));
}

function mergeChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function parseBody(text: string, contentType: string | null): unknown {
  if (!text) return null;
  const trimmed = text.trimStart();
  const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[");
  if (contentType?.includes("json") || looksJson) {
    try {
      return JSON.parse(text);
    } catch {
      // Content-Type lied, or truncated by the size cap — fall back to raw text.
    }
  }
  return text;
}

/** Shape a real fetch Response into the app's ExecuteResult. */
export function buildResult(res: Response, text: string, startedAt: number): ExecuteResult {
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return {
    status: res.status,
    statusText: res.statusText,
    headers,
    body: parseBody(text, res.headers.get("content-type")),
    durationMs: Date.now() - startedAt,
    sizeBytes: new TextEncoder().encode(text).length,
    responseTokens: estimateTokens(text)
  };
}

/** A synthetic result for failures (network, CORS, timeout) — status 0. */
export function errorResult(message: string, startedAt: number): ExecuteResult {
  return {
    status: 0,
    statusText: message,
    headers: {},
    body: { error: message },
    durationMs: Date.now() - startedAt,
    sizeBytes: 0,
    responseTokens: 0
  };
}
