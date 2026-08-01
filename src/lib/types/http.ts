/** Core HTTP vocabulary shared across specs, requests, and responses. */

/**
 * Every method the request editor can send. The standard seven plus the WebDAV
 * set; CONNECT / TRACE / PRI are omitted because the Fetch standard forbids them
 * (they'd only ever error on send).
 */
export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS"
  | "PROPFIND"
  | "PROPPATCH"
  | "MKCOL"
  | "COPY"
  | "MOVE"
  | "LOCK"
  | "UNLOCK";

export const HTTP_METHODS: readonly HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "PROPFIND",
  "PROPPATCH",
  "MKCOL",
  "COPY",
  "MOVE",
  "LOCK",
  "UNLOCK"
];

/** Where a parameter is carried, per OpenAPI. */
export type ParameterLocation = "path" | "query" | "header" | "cookie";

export interface Parameter {
  name: string;
  location: ParameterLocation;
  required: boolean;
  /** Loose OpenAPI schema type, e.g. "string" | "integer". */
  type: string;
  description?: string;
}
