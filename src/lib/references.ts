import type { Endpoint, SchemaInfo } from "@/lib/types";

/**
 * References are embedded in the composer text as tokens: `@[METHOD /path]` for
 * an endpoint and `@[#SchemaName]` for a schema. Because the source of truth is a
 * plain string, reference order is inherent and interleaving text with references
 * is free. Parsing is total: anything that isn't a well-formed token is treated as
 * ordinary text, so a half-edited token can never break sending.
 */
const TOKEN_SOURCE = "@\\[(?:([A-Z]+) ([^\\]\\n]+)|#([^\\]\\n]+))\\]";

/** The literal token for an endpoint, inserted into the composer at the caret. */
export function referenceToken(endpoint: Endpoint): string {
  return `@[${endpoint.method} ${endpoint.path}]`;
}

/** The literal token for a schema, inserted into the composer at the caret. */
export function schemaReferenceToken(schema: SchemaInfo): string {
  return `@[#${schema.name}]`;
}

/** Matches a complete token ending exactly at a position (for atomic backspace). */
export const TOKEN_AT_END = new RegExp(`${TOKEN_SOURCE}$`);

export type ComposerSegment =
  | { type: "text"; text: string }
  | { type: "endpoint"; method: string; path: string; raw: string }
  | { type: "schema"; name: string; raw: string };

/** A reference the user clicked inside a message, to be focused in the sidebar. */
export type ReferenceClick =
  | { kind: "endpoint"; method: string; path: string }
  | { kind: "schema"; name: string };

/** Recognize an inline-code string as an endpoint or schema reference, or null. */
export function parseReference(text: string): ReferenceClick | null {
  const endpoint = text.match(/^([A-Z]+)\s(\/\S*)$/);
  if (endpoint) return { kind: "endpoint", method: endpoint[1], path: endpoint[2] };
  if (/^#[A-Za-z0-9_.-]+$/.test(text)) return { kind: "schema", name: text.slice(1) };
  return null;
}

/** Split composer text into ordered text / reference segments. */
export function parseComposer(value: string): ComposerSegment[] {
  const segments: ComposerSegment[] = [];
  const re = new RegExp(TOKEN_SOURCE, "g");
  let last = 0;
  for (const match of value.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ type: "text", text: value.slice(last, index) });
    if (match[1] !== undefined) {
      segments.push({ type: "endpoint", method: match[1], path: match[2], raw: match[0] });
    } else {
      segments.push({ type: "schema", name: match[3], raw: match[0] });
    }
    last = index + match[0].length;
  }
  if (last < value.length) segments.push({ type: "text", text: value.slice(last) });
  return segments;
}

/** Strip control characters (keeping tab + newline) that could corrupt the prompt. */
function sanitizeText(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 9 || code === 10) {
      out += ch; // tab / newline are legitimate
    } else if (code >= 32 && code !== 127) {
      out += ch; // printable
    }
  }
  return out;
}

export interface PreparedMessage {
  /** Readable message for the chat bubble + prompt (refs rendered inline). */
  text: string;
  /** Ordered, de-duped endpoints referenced, resolved against the loaded spec. */
  references: Endpoint[];
  /** Ordered, de-duped schemas referenced, resolved against the loaded spec. */
  schemaReferences: SchemaInfo[];
  /** True when there's nothing worth sending. */
  isEmpty: boolean;
}

/**
 * Turn raw composer text into a clean message plus the ordered endpoints and
 * schemas it references (resolved against the loaded spec, de-duped). Unresolved
 * references still render inline but are simply not grounded.
 */
export function prepareMessage(
  value: string,
  endpoints: Endpoint[],
  schemas: SchemaInfo[]
): PreparedMessage {
  const endpointByKey = new Map(endpoints.map((e) => [`${e.method} ${e.path}`, e]));
  const schemaByName = new Map(schemas.map((s) => [s.name, s]));
  const references: Endpoint[] = [];
  const schemaReferences: SchemaInfo[] = [];
  const seenEndpoints = new Set<string>();
  const seenSchemas = new Set<string>();
  let text = "";

  for (const segment of parseComposer(value)) {
    if (segment.type === "text") {
      text += sanitizeText(segment.text);
      continue;
    }
    if (segment.type === "endpoint") {
      text += `\`${segment.method} ${segment.path}\``;
      const endpoint = endpointByKey.get(`${segment.method} ${segment.path}`);
      if (endpoint && !seenEndpoints.has(endpoint.id)) {
        seenEndpoints.add(endpoint.id);
        references.push(endpoint);
      }
      continue;
    }
    text += `\`#${segment.name}\``;
    const schema = schemaByName.get(segment.name);
    if (schema && !seenSchemas.has(schema.name)) {
      seenSchemas.add(schema.name);
      schemaReferences.push(schema);
    }
  }

  text = text.trim();
  return { text, references, schemaReferences, isEmpty: text.length === 0 };
}
