import type { Endpoint, SchemaInfo } from "@/lib/types";

const TOKEN_SOURCE = "@\\[(?:([A-Z]+) ([^\\]\\n]+)|#([^\\]\\n]+))\\]";

export function referenceToken(endpoint: Endpoint): string {
  return `@[${endpoint.method} ${endpoint.path}]`;
}

export function schemaReferenceToken(schema: SchemaInfo): string {
  return `@[#${schema.name}]`;
}

export const TOKEN_AT_END = new RegExp(`${TOKEN_SOURCE}$`);

export type ComposerSegment =
  | { type: "text"; text: string }
  | { type: "endpoint"; method: string; path: string; raw: string }
  | { type: "schema"; name: string; raw: string };

export type ReferenceClick =
  | { kind: "endpoint"; method: string; path: string }
  | { kind: "schema"; name: string };

export function parseReference(text: string): ReferenceClick | null {
  const endpoint = text.match(/^([A-Z]+)\s(\/\S*)$/);
  if (endpoint) return { kind: "endpoint", method: endpoint[1], path: endpoint[2] };
  if (/^#[A-Za-z0-9_.-]+$/.test(text)) return { kind: "schema", name: text.slice(1) };
  return null;
}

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

function sanitizeText(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code === 9 || code === 10) {
      out += ch;
    } else if (code >= 32 && code !== 127) {
      out += ch;
    }
  }
  return out;
}

export interface PreparedMessage {
  text: string;

  references: Endpoint[];

  schemaReferences: SchemaInfo[];

  isEmpty: boolean;
}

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
