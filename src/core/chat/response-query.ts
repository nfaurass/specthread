import type { ChatMessage } from "@/lib/types";

/**
 * On-demand inspection of run responses. The full body of every executed request
 * already travels in the chat history; instead of dumping it into the prompt (and
 * blowing the context), we index it here and let the model search or page through
 * it via the queryResponse tool — so deep items in a long response stay reachable.
 */

export interface StoredResponse {
  label: string;
  status: number;
  body: unknown;
}

/** Index the run results in history by `METHOD /path` (the latest run of each wins). */
export function collectResponses(history: ChatMessage[]): StoredResponse[] {
  const map = new Map<string, StoredResponse>();
  for (const message of history) {
    if (message.role !== "assistant") continue;
    for (const part of message.parts ?? []) {
      // Media responses aren't queryable JSON, so skip them.
      if (part.type !== "request" || !part.result || part.result.media) continue;
      const { request, result } = part;
      const label = `${request.method} ${request.target?.pathTemplate ?? request.url}`;
      map.set(label, { label, status: result.status, body: result.body });
    }
  }
  return [...map.values()];
}

export interface InspectArgs {
  endpoint: string;
  search?: string;
  path?: string;
  offset?: number;
  limit?: number;
}

const MAX_CHARS = 6000;
const NOT_FOUND = Symbol("not-found");

/** Cap a value's serialized size so one tool call can't flood the context. */
function bounded(value: unknown, max = MAX_CHARS): unknown {
  const serialized = JSON.stringify(value) ?? "null";
  if (serialized.length <= max) return value;
  return {
    truncated: true,
    chars: serialized.length,
    preview: `${serialized.slice(0, max)}…`,
    hint: "Narrow with search, path, or a smaller limit."
  };
}

/** Walk a dot/bracket path like `data.items[2].name` into a value. */
function navigate(data: unknown, path: string): unknown | typeof NOT_FOUND {
  const tokens = path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .map((t) => t.trim())
    .filter(Boolean);
  let current: unknown = data;
  for (const token of tokens) {
    if (current === null || typeof current !== "object") return NOT_FOUND;
    current = (current as Record<string, unknown>)[token];
    if (current === undefined) return NOT_FOUND;
  }
  return current;
}

/** Array elements whose serialized form contains the term, with their indices. */
function searchArray(items: unknown[], term: string, limit: number) {
  const matches: { index: number; value: unknown }[] = [];
  for (let i = 0; i < items.length && matches.length < limit; i++) {
    if ((JSON.stringify(items[i]) ?? "").toLowerCase().includes(term)) {
      matches.push({ index: i, value: items[i] });
    }
  }
  return matches;
}

/** Paths inside an object whose key or primitive value contains the term. */
function searchObject(root: unknown, term: string, max: number) {
  const out: { path: string; value: unknown }[] = [];
  const walk = (node: unknown, path: string) => {
    if (out.length >= max) return;
    if (Array.isArray(node)) {
      node.forEach((v, i) => {
        walk(v, `${path}[${i}]`);
      });
      return;
    }
    if (node && typeof node === "object") {
      for (const [key, value] of Object.entries(node)) {
        if (out.length >= max) return;
        const here = path ? `${path}.${key}` : key;
        const primitive =
          typeof value === "string" || typeof value === "number" || typeof value === "boolean";
        if (
          key.toLowerCase().includes(term) ||
          (primitive && String(value).toLowerCase().includes(term))
        ) {
          out.push({ path: here, value: bounded(value, 500) });
        } else {
          walk(value, here);
        }
      }
    }
  };
  walk(root, "");
  return out;
}

/** Locate a response by label — exact, then partial, then path-only. */
function findResponse(responses: StoredResponse[], endpoint: string): StoredResponse | undefined {
  const norm = endpoint.trim().toLowerCase();
  return (
    responses.find((r) => r.label.toLowerCase() === norm) ??
    responses.find((r) => r.label.toLowerCase().includes(norm)) ??
    responses.find((r) => r.label.toLowerCase().endsWith(norm))
  );
}

/** Answer a queryResponse tool call: search, drill, or page through a run response. */
export function inspectResponse(responses: StoredResponse[], args: InspectArgs): unknown {
  if (responses.length === 0) {
    return {
      found: false,
      message: "The user hasn't run any request yet, so there's nothing to inspect."
    };
  }
  const available = responses.map((r) => r.label).join(", ");

  // The model sometimes calls this without an endpoint. Don't crash on it —
  // point it at what's actually inspectable.
  const endpoint = typeof args.endpoint === "string" ? args.endpoint.trim() : "";
  if (!endpoint) {
    return {
      found: false,
      message: `Specify which response to inspect as "METHOD /path". Available: ${available}.`
    };
  }

  const response = findResponse(responses, endpoint);
  if (!response) {
    return {
      found: false,
      message: `No run response matches "${endpoint}". Available: ${available}.`
    };
  }

  let data: unknown = response.body;
  if (args.path) {
    const navigated = navigate(data, args.path);
    if (navigated === NOT_FOUND) {
      return { found: false, message: `Path "${args.path}" doesn't exist in that response.` };
    }
    data = navigated;
  }

  const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);

  if (args.search) {
    const term = args.search.toLowerCase();
    if (Array.isArray(data)) {
      const matches = searchArray(data, term, limit);
      return {
        found: true,
        totalItems: data.length,
        matched: matches.length,
        items: bounded(matches)
      };
    }
    const hits = searchObject(data, term, limit);
    return { found: true, matched: hits.length, results: bounded(hits) };
  }

  if (Array.isArray(data)) {
    const offset = Math.max(args.offset ?? 0, 0);
    const slice = data.slice(offset, offset + limit);
    return {
      found: true,
      totalItems: data.length,
      offset,
      returned: slice.length,
      items: bounded(slice)
    };
  }

  return { found: true, data: bounded(data) };
}
