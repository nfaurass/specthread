import type { Endpoint, HttpMethod, ProposedRequest, RequestTarget } from "@/lib/types";
import type { RequestContext } from "../context";
import { applyAuthChoice, buildAuthOptions, initialAuthChoice } from "./auth";
import { cookieHeader, initialParamValues, paramKey, renderUrl } from "./params";

/** Used when no base URL is configured, so a proposed request stays concrete. */
const FALLBACK_BASE_URL = "https://api.example.com";

/**
 * Attach the spec's security to a freshly-built request: resolve the endpoint's
 * auth options, apply the best-credentialed one, and keep the rest for the card's
 * selector. A no-op when the endpoint declares no (usable) auth.
 */
function withSpecAuth(
  request: ProposedRequest,
  endpoint: Endpoint | undefined,
  context: RequestContext
): ProposedRequest {
  const options = buildAuthOptions(endpoint, context.securitySchemes, context.credentials);
  if (options.length === 0) return request;
  return applyAuthChoice(
    { ...request, authOptions: options, authChoice: 0 },
    initialAuthChoice(options)
  );
}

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

/**
 * Build a concrete request from an endpoint, grounded in the target-API context.
 * Path/required params are pre-filled with placeholders (so Execute won't fail on
 * a missing param) and every param is left editable via the Params tab.
 */
export function buildRequest(endpoint: Endpoint, context: RequestContext): ProposedRequest {
  const target: RequestTarget = {
    baseUrl: (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, ""),
    pathTemplate: endpoint.path
  };
  const values = initialParamValues(endpoint.parameters);

  // Defaults form the baseline; the request's own headers take precedence.
  const headers = collectHeaders(context.defaultHeaders);
  headers.Accept = "application/json";
  for (const param of endpoint.parameters) {
    if (param.location !== "header") continue;
    const value = values[paramKey(param)];
    if (value) headers[param.name] = value;
  }
  const cookie = cookieHeader(endpoint.parameters, values);
  if (cookie) headers.Cookie = cookie;
  if (endpoint.exampleBody !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }

  return withSpecAuth(
    {
      method: endpoint.method,
      url: renderUrl(target, endpoint.parameters, values),
      headers,
      body: endpoint.exampleBody,
      rationale: endpoint.summary,
      parameters: endpoint.parameters,
      target,
      paramValues: values
    },
    endpoint,
    context
  );
}

/** The model's proposeRequest tool call, before we ground it in the target context. */
export interface RequestProposal {
  method: string;
  path: string;
  pathParams?: Record<string, string>;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  rationale?: string;
}

/**
 * Turn the model's proposeRequest tool call into a concrete request, applying the
 * target-API context (base URL, auth, default headers) rather than trusting the
 * model for those. Resolves against the spec when the operation is known.
 */
export function buildRequestFromProposal(
  proposal: RequestProposal,
  endpoints: Endpoint[],
  context: RequestContext
): ProposedRequest {
  const method = proposal.method.toUpperCase() as HttpMethod;
  const endpoint = endpoints.find((e) => e.method === method && e.path === proposal.path);
  const base = (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "");

  // Seed param values from the spec, then overlay the model's choices.
  const values = endpoint ? initialParamValues(endpoint.parameters) : {};
  for (const [name, value] of Object.entries(proposal.pathParams ?? {}))
    values[`path:${name}`] = value;
  for (const [name, value] of Object.entries(proposal.query ?? {})) values[`query:${name}`] = value;

  const headers = collectHeaders(context.defaultHeaders);
  headers.Accept = "application/json";
  for (const [name, value] of Object.entries(proposal.headers ?? {})) {
    headers[name] = value;
    values[`header:${name}`] = value;
  }
  const cookie = cookieHeader(endpoint?.parameters ?? [], values);
  if (cookie) headers.Cookie = cookie;
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }
  if (proposal.body !== undefined) headers["Content-Type"] = "application/json";

  let path = proposal.path;
  for (const [name, value] of Object.entries(proposal.pathParams ?? {})) {
    path = path.replaceAll(`{${name}}`, encodeURIComponent(value));
  }
  const search = new URLSearchParams(proposal.query ?? {}).toString();

  return withSpecAuth(
    {
      method,
      url: `${base}${path}${search ? `?${search}` : ""}`,
      headers,
      body: proposal.body,
      rationale: proposal.rationale ?? endpoint?.summary,
      parameters: endpoint?.parameters,
      target: { baseUrl: base, pathTemplate: proposal.path },
      paramValues: values
    },
    endpoint,
    context
  );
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
      body,
      // The raw URL is now authoritative, so param-driven URL rebuilding stops.
      target: undefined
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
