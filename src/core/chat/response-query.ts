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

/** Comparison operators for a structured filter predicate. */
export type PredicateOp = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains" | "exists" | "in";

/** One structured filter over array items: `field <op> value`. */
export interface Predicate {
  /** Dot/bracket path within each item, e.g. `organization.name`. */
  field: string;
  op: PredicateOp;
  /** The comparison operand; omitted for `exists`. */
  value?: unknown;
}

export interface InspectArgs {
  endpoint: string;
  search?: string;
  path?: string;
  offset?: number;
  limit?: number;
  /** Project only these dot-paths from each item (a compact subset, not whole objects). */
  fields?: string[];
  /** Structured predicates over array items, ANDed together. */
  where?: Predicate[];
  /** Dot-path to sort array items by before paging. */
  sort?: string;
  order?: "asc" | "desc";
  /** Return only the count of matching items, not the items. */
  count?: boolean;
  /** Return counts of matching items grouped by this dot-path's value. */
  groupBy?: string;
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
    hint: "Narrow it: project with fields, filter with where/search, aggregate with count/groupBy, or lower limit."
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

/** Read the value at a dot/bracket path within an item; undefined when absent. */
function valueAt(item: unknown, path: string): unknown {
  const result = navigate(item, path);
  return result === NOT_FOUND ? undefined : result;
}

/** Numeric compare when both sides are numbers, else a locale string compare. */
function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

/** Equality that tolerates scalar type drift (the model may send `"200"` for `200`). */
function looseEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const scalar = (v: unknown) =>
    typeof v === "string" || typeof v === "number" || typeof v === "boolean";
  return scalar(a) && scalar(b) && String(a) === String(b);
}

/** Evaluate one predicate against an item. An unknown op never matches. */
function matchesPredicate(item: unknown, { field, op, value }: Predicate): boolean {
  const actual = valueAt(item, field);
  switch (op) {
    case "exists":
      return value === false ? actual === undefined : actual !== undefined;
    case "eq":
      return looseEqual(actual, value);
    case "ne":
      return !looseEqual(actual, value);
    case "gt":
      return actual !== undefined && compareValues(actual, value) > 0;
    case "gte":
      return actual !== undefined && compareValues(actual, value) >= 0;
    case "lt":
      return actual !== undefined && compareValues(actual, value) < 0;
    case "lte":
      return actual !== undefined && compareValues(actual, value) <= 0;
    case "contains":
      return String(actual ?? "")
        .toLowerCase()
        .includes(String(value ?? "").toLowerCase());
    case "in":
      return Array.isArray(value) && value.some((v) => looseEqual(actual, v));
    default:
      return false;
  }
}

/** Keep items satisfying every predicate (ANDed). */
function applyWhere(items: unknown[], where: Predicate[]): unknown[] {
  if (where.length === 0) return items;
  return items.filter((item) => where.every((p) => matchesPredicate(item, p)));
}

/** Sort by a dot-path: numbers numerically, else by string; undefined sorts last. */
function applySort(items: unknown[], key: string, order: "asc" | "desc"): unknown[] {
  const dir = order === "desc" ? -1 : 1;
  return [...items].sort((a, b) => {
    const av = valueAt(a, key);
    const bv = valueAt(b, key);
    if (av === undefined && bv === undefined) return 0;
    if (av === undefined) return 1;
    if (bv === undefined) return -1;
    return compareValues(av, bv) * dir;
  });
}

/** Count items grouped by a dot-path's stringified value. */
function groupCounts(items: unknown[], key: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const value = valueAt(item, key);
    const bucket = value === undefined ? "(missing)" : String(value);
    counts[bucket] = (counts[bucket] ?? 0) + 1;
  }
  return counts;
}

/** Project an object down to the requested dot-paths (keyed by the path as given). */
function projectItem(item: unknown, fields: string[]): unknown {
  if (!item || typeof item !== "object") return item;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = valueAt(item, field);
    if (value !== undefined) out[field] = value;
  }
  return out;
}

/**
 * A compact structural summary — top-level type, array length, and the keys of a
 * sample element — so the model can author a precise fields/where query in ONE
 * shot instead of probing or paging. Cheap enough to attach to every result.
 */
export function shapeOf(value: unknown): unknown {
  if (Array.isArray(value)) {
    const sample = value.find((v) => v && typeof v === "object" && !Array.isArray(v));
    return {
      type: "array",
      length: value.length,
      ...(sample ? { elementKeys: Object.keys(sample).slice(0, 40) } : {})
    };
  }
  if (value && typeof value === "object") {
    return { type: "object", keys: Object.keys(value).slice(0, 40) };
  }
  return { type: value === null ? "null" : typeof value };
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

/**
 * Answer a queryResponse tool call. Resolves the run, drills to `path`, then runs
 * the pipeline server-side — filter (where) → search → aggregate (count/groupBy)
 * or sort → project (fields) → page — returning only the distilled result plus a
 * `shape` hint, so the model spends tokens on the answer, not the raw body.
 */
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
      return {
        found: false,
        message: `Path "${args.path}" doesn't exist in that response.`,
        shape: shapeOf(response.body)
      };
    }
    data = navigated;
  }

  const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);
  const fields = Array.isArray(args.fields)
    ? args.fields.filter((f) => typeof f === "string" && f.length > 0)
    : [];

  if (Array.isArray(data)) {
    // Narrow first — structured predicates, then a substring pass — both ANDed.
    let items: unknown[] = data;
    if (args.where && args.where.length > 0) items = applyWhere(items, args.where);
    if (args.search) {
      const term = args.search.toLowerCase();
      items = items.filter((el) => (JSON.stringify(el) ?? "").toLowerCase().includes(term));
    }
    const matched = items.length;

    // Aggregations return a tiny result — the whole point of not paging.
    if (args.count) return { found: true, total: data.length, matched };
    if (args.groupBy) {
      return {
        found: true,
        total: data.length,
        matched,
        groups: bounded(groupCounts(items, args.groupBy))
      };
    }

    if (args.sort) items = applySort(items, args.sort, args.order === "desc" ? "desc" : "asc");
    const offset = Math.max(args.offset ?? 0, 0);
    const page = items.slice(offset, offset + limit);
    const projected = fields.length > 0 ? page.map((it) => projectItem(it, fields)) : page;
    return {
      found: true,
      total: data.length,
      matched,
      offset,
      returned: page.length,
      shape: shapeOf(data),
      items: bounded(projected)
    };
  }

  // Object / primitive body.
  if (args.search) {
    const hits = searchObject(data, args.search.toLowerCase(), limit);
    return { found: true, matched: hits.length, results: bounded(hits) };
  }
  if (fields.length > 0) {
    return { found: true, shape: shapeOf(data), data: bounded(projectItem(data, fields)) };
  }
  return { found: true, shape: shapeOf(data), data: bounded(data) };
}
