import type { ChatMessage, ProposedRequest } from "@/lib/types";

/**
 * On-demand inspection of run responses. The full body of every executed request
 * already travels in the chat history; instead of dumping it into the prompt (and
 * blowing the context), we index it here and let the model search or page through
 * it via the queryResponse tool — so deep items in a long response stay reachable.
 */

export interface StoredResponse {
  /** Short, stable handle (e.g. `r7`) the model can pass to pin this exact run. */
  id: string;
  /** Human label: `METHOD /path?query` — disambiguates near-identical requests. */
  label: string;
  status: number;
  body: unknown;
}

/**
 * The short, stable handle for a request part, derived from the part's unique
 * append-only counter so the id the user sees on a card matches the one the model
 * sees beside the result. Uniqueness comes straight from the part id's counter.
 */
export function responseHandle(partId: string): string {
  const match = /(\d+)$/.exec(partId);
  return match ? `r${match[1]}` : `r${partId}`;
}

/**
 * The disambiguating label for a run: method + the request's real path AND query.
 * Unlike the bare path template, this separates `?q=cats` from `?q=dogs`, so two
 * calls to the same endpoint don't read as the same thing.
 */
export function responseLabel(request: ProposedRequest): string {
  let pathQuery = request.url;
  try {
    const url = new URL(request.url);
    pathQuery = url.pathname + url.search;
  } catch {
    // Relative or malformed URL — fall back to it verbatim.
  }
  return `${request.method} ${pathQuery}`;
}

/**
 * Index every run in history — one entry per executed request part, each carrying
 * its stable id. Nothing is collapsed here (so any historical run stays reachable
 * by id); retry-collapse happens at lookup time, where a `METHOD /path` query
 * resolves to the best run rather than an arbitrary one.
 */
export function collectResponses(history: ChatMessage[]): StoredResponse[] {
  const out: StoredResponse[] = [];
  for (const message of history) {
    if (message.role !== "assistant") continue;
    for (const part of message.parts ?? []) {
      // Media responses aren't queryable JSON, so skip them.
      if (part.type !== "request" || !part.result || part.result.media) continue;
      out.push({
        id: responseHandle(part.id),
        label: responseLabel(part.request),
        status: part.result.status,
        body: part.result.body
      });
    }
  }
  return out;
}

/** True for a 2xx status. */
function isOk(status: number): boolean {
  return status >= 200 && status < 300;
}

/**
 * Collapse retries: one entry per label, keeping the run the model should reason
 * over — the latest successful (2xx) run, or the latest run overall when none
 * succeeded. Input order is document order, so a later winner naturally replaces
 * an earlier one. This is what makes a re-run "overwrite" the old failed attempt.
 */
function bestPerLabel(responses: StoredResponse[]): StoredResponse[] {
  const map = new Map<string, StoredResponse>();
  for (const response of responses) {
    const prev = map.get(response.label);
    if (!prev || isOk(response.status) || !isOk(prev.status)) {
      map.set(response.label, response);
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

/**
 * Locate a response. An exact id (e.g. `r7`) pins that precise run — the only way
 * to reach a superseded attempt. Otherwise the term is treated as a label and
 * resolved against the best run per label (latest success), so a `METHOD /path`
 * query lands on the run worth reading, not an arbitrary retry.
 */
function findResponse(responses: StoredResponse[], endpoint: string): StoredResponse | undefined {
  const norm = endpoint.trim().replace(/^#/, "").toLowerCase();
  const byId = responses.find((r) => r.id.toLowerCase() === norm);
  if (byId) return byId;
  const best = bestPerLabel(responses);
  return (
    best.find((r) => r.label.toLowerCase() === norm) ??
    best.find((r) => r.label.toLowerCase().includes(norm)) ??
    best.find((r) => r.label.toLowerCase().endsWith(norm))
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
  const available = bestPerLabel(responses)
    .map((r) => `${r.id} (${r.label})`)
    .join(", ");

  // The model sometimes calls this without an endpoint. Don't crash on it —
  // point it at what's actually inspectable.
  const endpoint = typeof args.endpoint === "string" ? args.endpoint.trim() : "";
  if (!endpoint) {
    return {
      found: false,
      message: `Specify which response to inspect by its id (e.g. r7) or "METHOD /path". Available: ${available}.`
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
