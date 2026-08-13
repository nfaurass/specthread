import { parse as parseYaml } from "yaml";
import type {
  Endpoint,
  HttpMethod,
  Parameter,
  ParameterLocation,
  SchemaInfo,
  SecurityScheme,
  SecuritySchemeType,
  ServerInfo,
  SpecContact,
  SpecLicense,
  SpecSummary,
  TagInfo
} from "@/lib/types";
import { SpecLoadError } from "./contract";

/**
 * A real (dependency-light) OpenAPI 3.x / Swagger 2.0 reader: parse JSON or
 * YAML, resolve local `$ref`s, and flatten operations into the app's domain
 * types. Isomorphic — safe to run in the browser or in a route handler.
 */

type Obj = Record<string, unknown>;
const PARAM_LOCATIONS: readonly ParameterLocation[] = ["path", "query", "header", "cookie"];
// The operation keys OpenAPI defines on a path item (trace is parsed but not
// sendable, so it's excluded); WebDAV verbs aren't OpenAPI operations.
const OPERATION_METHODS = new Set(["get", "put", "post", "delete", "options", "head", "patch"]);

function isObject(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function asRecord(value: unknown): Obj {
  return isObject(value) ? value : {};
}

/** Resolve a local JSON-pointer ref ("#/a/b"); returns undefined for external refs. */
function resolveRef(root: Obj, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  const parts = ref
    .slice(2)
    .split("/")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  let node: unknown = root;
  for (const part of parts) {
    if (!isObject(node)) return undefined;
    node = node[part];
  }
  return node;
}

/** Follow a chain of `$ref`s to the concrete node, guarding against cycles. */
function deref(root: Obj, node: unknown): unknown {
  let current = node;
  const seen = new Set<string>();
  while (isObject(current) && typeof current.$ref === "string") {
    if (seen.has(current.$ref)) return {};
    seen.add(current.$ref);
    current = resolveRef(root, current.$ref);
  }
  return current;
}

function parseDocument(text: string): Obj {
  const trimmed = text.trim();
  if (!trimmed) throw new SpecLoadError("Enter a spec URL or paste the spec text.");

  let doc: unknown;
  try {
    doc = JSON.parse(trimmed);
  } catch {
    try {
      doc = parseYaml(trimmed);
    } catch {
      throw new SpecLoadError("Couldn't parse that as JSON or YAML.");
    }
  }
  if (!isObject(doc)) {
    throw new SpecLoadError("Couldn't parse that as an OpenAPI spec. Paste a URL, JSON, or YAML.");
  }
  return doc;
}

/**
 * @param sourceUrl - The URL the spec was fetched from, used to resolve relative
 *   server URLs (e.g. `/api/v3`) into absolute, runnable ones.
 */
export function parseSpecDocument(text: string, sourceUrl?: string): SpecSummary {
  const doc = parseDocument(text);
  const openapiVersion = asString(doc.openapi) ?? asString(doc.swagger);
  if (!openapiVersion) {
    throw new SpecLoadError("That doesn't look like an OpenAPI or Swagger document.");
  }
  const isV2 = asString(doc.swagger) !== undefined && asString(doc.openapi) === undefined;

  const globalSecurity = parseSecurity(doc.security);
  const endpoints = flattenEndpoints(doc, isV2, globalSecurity);
  if (endpoints.length === 0) {
    throw new SpecLoadError("That spec parsed but contains zero endpoints — nothing to load.");
  }

  const info = asRecord(doc.info);
  return {
    title: asString(info.title) ?? "Untitled API",
    version: asString(info.version),
    openapiVersion,
    description: asString(info.description),
    contact: parseContact(info.contact),
    license: parseLicense(info.license),
    termsOfService: asString(info.termsOfService),
    servers: parseServers(doc, isV2, sourceUrl),
    tags: parseTags(doc.tags),
    schemas: parseSchemas(doc, isV2),
    securitySchemes: parseSecuritySchemes(doc, isV2),
    endpoints
  };
}

/**
 * Read `components.securitySchemes` (v3) / `securityDefinitions` (v2) into a flat
 * catalog. Swagger 2.0's `basic` type is normalized to http/basic so downstream
 * auth handling is uniform across versions.
 */
function parseSecuritySchemes(doc: Obj, isV2: boolean): SecurityScheme[] {
  const raw = isV2
    ? asRecord(doc.securityDefinitions)
    : asRecord(asRecord(doc.components).securitySchemes);

  return Object.entries(raw).flatMap(([key, value]): SecurityScheme[] => {
    const s = asRecord(deref(doc, value));
    const rawType = asString(s.type);
    if (!rawType) return [];

    if (isV2 && rawType === "basic") {
      return [{ key, type: "http", scheme: "basic", description: asString(s.description) }];
    }
    const type = rawType as SecuritySchemeType;
    return [
      {
        key,
        type,
        description: asString(s.description),
        in: asString(s.in) as SecurityScheme["in"],
        paramName: asString(s.name),
        scheme: asString(s.scheme),
        bearerFormat: asString(s.bearerFormat)
      }
    ];
  });
}

/** Normalize a `security` block into an OR-list of AND-lists of scheme keys. */
function parseSecurity(value: unknown): string[][] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((requirement) => Object.keys(asRecord(requirement)));
}

/** Resolve a possibly-relative URL against the spec's source URL. */
function absolutize(url: string, sourceUrl: string | undefined): string {
  if (/^https?:\/\//i.test(url)) return url;
  if (!sourceUrl) return url;
  try {
    return new URL(url, sourceUrl).toString();
  } catch {
    return url;
  }
}

function parseContact(value: unknown): SpecContact | undefined {
  const c = asRecord(value);
  const name = asString(c.name);
  const url = asString(c.url);
  const email = asString(c.email);
  if (!name && !url && !email) return undefined;
  return { name, url, email };
}

function parseLicense(value: unknown): SpecLicense | undefined {
  const l = asRecord(value);
  const name = asString(l.name);
  if (!name) return undefined;
  return { name, url: asString(l.url) };
}

function parseServers(doc: Obj, isV2: boolean, sourceUrl?: string): ServerInfo[] {
  const servers = collectServers(doc, isV2, sourceUrl);
  if (servers.length > 0) return servers;
  // Nothing usable declared — fall back to the spec's own origin when known
  // (the OpenAPI default when `servers` is omitted).
  if (sourceUrl) {
    try {
      return [{ url: new URL(sourceUrl).origin }];
    } catch {
      // sourceUrl wasn't a valid absolute URL — leave empty.
    }
  }
  return [];
}

function collectServers(doc: Obj, isV2: boolean, sourceUrl?: string): ServerInfo[] {
  if (isV2) {
    const basePath = asString(doc.basePath) ?? "";
    const host = asString(doc.host);
    if (host) {
      const schemes = asArray(doc.schemes)
        .map(asString)
        .filter((s): s is string => s !== undefined);
      const list = schemes.length > 0 ? schemes : ["https"];
      return list.map((scheme) => ({ url: `${scheme}://${host}${basePath}` }));
    }
    // Swagger 2.0 with no host is served relative to its own origin.
    return sourceUrl ? [{ url: absolutize(basePath || "/", sourceUrl) }] : [];
  }
  return asArray(doc.servers).flatMap((s) => {
    const record = asRecord(s);
    const url = asString(record.url);
    return url
      ? [{ url: absolutize(url, sourceUrl), description: asString(record.description) }]
      : [];
  });
}

function parseTags(value: unknown): TagInfo[] {
  return asArray(value).flatMap((t) => {
    const record = asRecord(t);
    const name = asString(record.name);
    return name ? [{ name, description: asString(record.description) }] : [];
  });
}

/** Where named schemas live in the document, by spec version. */
const SCHEMA_REF_PREFIX = { v3: "#/components/schemas/", v2: "#/definitions/" } as const;

/** The schema name a `$ref` points at, or undefined if it isn't a named-schema ref. */
function schemaNameFromRef(ref: string, isV2: boolean): string | undefined {
  const prefix = isV2 ? SCHEMA_REF_PREFIX.v2 : SCHEMA_REF_PREFIX.v3;
  if (!ref.startsWith(prefix)) return undefined;
  return ref.slice(prefix.length).replace(/~1/g, "/").replace(/~0/g, "~");
}

/**
 * Walk any node (an operation, a parameter list, …) collecting every named
 * component schema it references — following each `$ref` into its target so
 * nested/transitive references are captured too. `visited` guards ref cycles.
 */
function collectSchemaRefs(
  root: Obj,
  node: unknown,
  isV2: boolean,
  found: Set<string>,
  visited: Set<string>
): void {
  if (Array.isArray(node)) {
    for (const item of node) collectSchemaRefs(root, item, isV2, found, visited);
    return;
  }
  if (!isObject(node)) return;

  const ref = asString(node.$ref);
  if (ref) {
    if (visited.has(ref)) return;
    visited.add(ref);
    const name = schemaNameFromRef(ref, isV2);
    if (name) found.add(name);
    collectSchemaRefs(root, resolveRef(root, ref), isV2, found, visited);
    return;
  }
  for (const value of Object.values(node)) {
    collectSchemaRefs(root, value, isV2, found, visited);
  }
}

function parseSchemas(doc: Obj, isV2: boolean): SchemaInfo[] {
  const schemas = isV2 ? asRecord(doc.definitions) : asRecord(asRecord(doc.components).schemas);
  return Object.entries(schemas).map(([name, schema]) => ({
    name,
    description: asString(asRecord(schema).description),
    example: sampleFromSchema(doc, schema, new Set())
  }));
}

function flattenEndpoints(
  doc: Obj,
  isV2: boolean,
  globalSecurity: string[][] | undefined
): Endpoint[] {
  const paths = asRecord(doc.paths);
  const endpoints: Endpoint[] = [];

  for (const [path, rawItem] of Object.entries(paths)) {
    const item = asRecord(deref(doc, rawItem));
    const sharedParams = asArray(item.parameters);

    for (const [methodKey, rawOp] of Object.entries(item)) {
      if (!OPERATION_METHODS.has(methodKey.toLowerCase())) continue;
      const op = asRecord(rawOp);
      const method = methodKey.toUpperCase() as HttpMethod;
      const exampleBody = parseRequestBody(doc, op, isV2);
      // Per-operation security overrides the global default (including `[]` = public).
      const security = parseSecurity(op.security) ?? globalSecurity;

      // Named schemas this operation touches (body + params + responses).
      const schemaNames = new Set<string>();
      const visitedRefs = new Set<string>();
      collectSchemaRefs(doc, op, isV2, schemaNames, visitedRefs);
      collectSchemaRefs(doc, sharedParams, isV2, schemaNames, visitedRefs);

      endpoints.push({
        id: `${method}:${path}`,
        method,
        path,
        tag: asString(asArray(op.tags)[0]) ?? "default",
        summary: asString(op.summary) ?? asString(op.operationId),
        parameters: parseParameters(doc, [...sharedParams, ...asArray(op.parameters)], isV2),
        exampleBody,
        security,
        schemas: schemaNames.size > 0 ? [...schemaNames].sort() : undefined
      });
    }
  }
  return endpoints;
}

function parseParameters(root: Obj, raw: unknown[], isV2: boolean): Parameter[] {
  const params: Parameter[] = [];
  for (const entry of raw) {
    const param = asRecord(deref(root, entry));
    const name = asString(param.name);
    const location = asString(param.in) as ParameterLocation | undefined;
    if (!name || !location || !PARAM_LOCATIONS.includes(location)) continue;

    const type = isV2
      ? (asString(param.type) ?? "string")
      : (asString(asRecord(param.schema).type) ?? "string");
    params.push({
      name,
      location,
      required: param.required === true || location === "path",
      type,
      description: asString(param.description)
    });
  }
  return params;
}

function parseRequestBody(root: Obj, op: Obj, isV2: boolean): unknown {
  if (isV2) {
    const bodyParam = asArray(op.parameters)
      .map(asRecord)
      .find((p) => asString(p.in) === "body");
    return bodyParam ? sampleFromSchema(root, bodyParam.schema, new Set()) : undefined;
  }
  const requestBody = asRecord(deref(root, op.requestBody));
  const json = asRecord(asRecord(requestBody.content)["application/json"]);
  if (json.example !== undefined) return json.example;
  if (!("schema" in json)) return undefined;
  return sampleFromSchema(root, json.schema, new Set());
}

// Hard limits on generated examples. The per-path `seen` set below only stops a
// branch from re-entering the SAME $ref — it does NOT stop combinatorial blowup
// across a web of DIFFERENT schemas that reference each other (a diamond expands
// every shared node once per path). A densely cross-referential schema graph can
// therefore expand into megabytes per example, bloating the payload we ship to the
// chat route. Bound both nesting depth and total emitted nodes so any single
// example stays small regardless of how tangled the schema is.
const MAX_SAMPLE_DEPTH = 12;
const MAX_SAMPLE_NODES = 800;

/** Build a representative example instance from a schema (example/default aware).
 * `ctx` carries a shared node budget for one top-level example; `depth` bounds
 * nesting. Both stop pathological (mutually recursive) schemas from exploding. */
function sampleFromSchema(
  root: Obj,
  schema: unknown,
  seen: Set<string>,
  ctx: { nodes: number } = { nodes: 0 },
  depth = 0
): unknown {
  if (depth > MAX_SAMPLE_DEPTH || ctx.nodes > MAX_SAMPLE_NODES) return null;
  ctx.nodes++;

  if (isObject(schema) && typeof schema.$ref === "string") {
    if (seen.has(schema.$ref)) return null;
    return sampleFromSchema(
      root,
      resolveRef(root, schema.$ref),
      new Set(seen).add(schema.$ref),
      ctx,
      depth + 1
    );
  }
  if (!isObject(schema)) return null;

  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;

  const enumValues = asArray(schema.enum);
  if (enumValues.length > 0) return enumValues[0];

  const allOf = asArray(schema.allOf);
  if (allOf.length > 0) {
    const merged: Obj = {};
    for (const part of allOf) {
      const sampled = sampleFromSchema(root, part, seen, ctx, depth + 1);
      if (isObject(sampled)) Object.assign(merged, sampled);
    }
    return merged;
  }
  const variant = asArray(schema.oneOf)[0] ?? asArray(schema.anyOf)[0];
  if (variant !== undefined) return sampleFromSchema(root, variant, seen, ctx, depth + 1);

  const type = asString(schema.type);
  const properties = asRecord(schema.properties);
  if (type === "object" || Object.keys(properties).length > 0) {
    const out: Obj = {};
    for (const [key, propSchema] of Object.entries(properties)) {
      if (ctx.nodes > MAX_SAMPLE_NODES) break;
      out[key] = sampleFromSchema(root, propSchema, seen, ctx, depth + 1);
    }
    return out;
  }
  if (type === "array") {
    return [sampleFromSchema(root, schema.items, seen, ctx, depth + 1)];
  }
  return samplePrimitive(type, asString(schema.format));
}

function samplePrimitive(type: string | undefined, format: string | undefined): unknown {
  switch (type) {
    case "string":
      if (format === "date-time") return new Date().toISOString();
      if (format === "date") return new Date().toISOString().slice(0, 10);
      if (format === "email") return "user@example.com";
      if (format === "uuid") return "00000000-0000-0000-0000-000000000000";
      return "string";
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return true;
    default:
      return null;
  }
}
