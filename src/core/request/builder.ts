import type { Endpoint, HttpMethod, ProposedRequest } from "@/lib/types";
import type { RequestContext } from "../context";

/** Used when no base URL is configured, so a proposed request stays concrete. */
const FALLBACK_BASE_URL = "https://petstore3.swagger.io/api/v3";

/** A user-editable draft of a proposed request, straight from the edit form. */
export interface RequestDraft {
  method: HttpMethod;
  url: string;
  headers: { name: string; value: string }[];
  bodyText: string;
}

export type ParseDraftResult =
  | { ok: true; request: ProposedRequest }
  | { ok: false; error: string };

/** Collapse header rows into a map, dropping unnamed ones. Later wins on dupes. */
function collectHeaders(rows: { name: string; value: string }[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (name) headers[name] = row.value;
  }
  return headers;
}

/** Build a concrete request from an endpoint, grounded in the target-API context. */
export function buildRequest(endpoint: Endpoint, context: RequestContext): ProposedRequest {
  // Fill path params with a placeholder id/name so the URL is runnable.
  const path = endpoint.path.replace(/\{(\w+)\}/g, (_match, name: string) =>
    name.toLowerCase().includes("name") ? "ada" : "7"
  );

  // Defaults form the baseline; the request's own headers take precedence.
  const headers = collectHeaders(context.defaultHeaders);
  headers.Accept = "application/json";
  if (endpoint.exampleBody !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }

  const base = (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "");
  return {
    method: endpoint.method,
    url: `${base}${path}`,
    headers,
    body: endpoint.exampleBody,
    rationale: endpoint.summary
  };
}

/** Validate + parse an edited draft back into a request. Never throws. */
export function parseDraft(base: ProposedRequest, draft: RequestDraft): ParseDraftResult {
  const trimmed = draft.bodyText.trim();
  let body: unknown;
  if (trimmed.length > 0) {
    try {
      body = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: "Body isn't valid JSON." };
    }
  }
  return {
    ok: true,
    request: {
      ...base,
      method: draft.method,
      url: draft.url.trim(),
      headers: collectHeaders(draft.headers),
      body
    }
  };
}

/** Render a proposed request as a copy-pasteable curl command. */
export function toCurl(request: ProposedRequest): string {
  const lines = [`curl -X ${request.method} '${request.url}'`];
  for (const [name, value] of Object.entries(request.headers)) {
    lines.push(`  -H '${name}: ${value}'`);
  }
  if (request.body !== undefined) {
    lines.push(`  -d '${JSON.stringify(request.body)}'`);
  }
  return lines.join(" \\\n");
}
