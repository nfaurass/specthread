import type { ChatMessage, ProposedRequest } from "@/lib/types";

export interface StoredResponse {
  id: string;

  label: string;
  status: number;
  body: unknown;
}

export function responseHandle(partId: string): string {
  const match = /(\d+)$/.exec(partId);
  return match ? `r${match[1]}` : `r${partId}`;
}

export function responseLabel(request: ProposedRequest): string {
  let pathQuery = request.url;
  try {
    const url = new URL(request.url);
    pathQuery = url.pathname + url.search;
  } catch {}
  return `${request.method} ${pathQuery}`;
}

export function collectResponses(history: ChatMessage[]): StoredResponse[] {
  const out: StoredResponse[] = [];
  for (const message of history) {
    if (message.role !== "assistant") continue;
    for (const part of message.parts ?? []) {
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

function isOk(status: number): boolean {
  return status >= 200 && status < 300;
}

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

export type PredicateOp = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains" | "exists" | "in";

export interface Predicate {
  field: string;
  op: PredicateOp;

  value?: unknown;
}

export interface InspectArgs {
  endpoint: string;
  search?: string;
  path?: string;
  offset?: number;
  limit?: number;

  fields?: string[];

  where?: Predicate[];

  sort?: string;
  order?: "asc" | "desc";

  count?: boolean;

  groupBy?: string;
}

const MAX_CHARS = 6000;
const NOT_FOUND = Symbol("not-found");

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

function valueAt(item: unknown, path: string): unknown {
  const result = navigate(item, path);
  return result === NOT_FOUND ? undefined : result;
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

function looseEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  const scalar = (v: unknown) =>
    typeof v === "string" || typeof v === "number" || typeof v === "boolean";
  return scalar(a) && scalar(b) && String(a) === String(b);
}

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

function applyWhere(items: unknown[], where: Predicate[]): unknown[] {
  if (where.length === 0) return items;
  return items.filter((item) => where.every((p) => matchesPredicate(item, p)));
}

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

function groupCounts(items: unknown[], key: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const value = valueAt(item, key);
    const bucket = value === undefined ? "(missing)" : String(value);
    counts[bucket] = (counts[bucket] ?? 0) + 1;
  }
  return counts;
}

function projectItem(item: unknown, fields: string[]): unknown {
  if (!item || typeof item !== "object") return item;
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = valueAt(item, field);
    if (value !== undefined) out[field] = value;
  }
  return out;
}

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
    let items: unknown[] = data;
    if (args.where && args.where.length > 0) items = applyWhere(items, args.where);
    if (args.search) {
      const term = args.search.toLowerCase();
      items = items.filter((el) => (JSON.stringify(el) ?? "").toLowerCase().includes(term));
    }
    const matched = items.length;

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

  if (args.search) {
    const hits = searchObject(data, args.search.toLowerCase(), limit);
    return { found: true, matched: hits.length, results: bounded(hits) };
  }
  if (fields.length > 0) {
    return { found: true, shape: shapeOf(data), data: bounded(projectItem(data, fields)) };
  }
  return { found: true, shape: shapeOf(data), data: bounded(data) };
}
