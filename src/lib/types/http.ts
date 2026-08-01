/** Core HTTP vocabulary shared across specs, requests, and responses. */

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export const HTTP_METHODS: readonly HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS"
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
