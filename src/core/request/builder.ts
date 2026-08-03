import type { Endpoint, HttpMethod, ProposedRequest, RequestTarget } from "@/lib/types";
import type { RequestContext } from "../context";
import {
  applyAuthChoice,
  buildAuthOptions,
  initialAuthChoice,
  rematerializeAuthOptions
} from "./auth";
import { applyParamValues, cookieHeader, initialParamValues, paramKey, renderUrl } from "./params";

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

/** The result of grounding a model proposal: a concrete request, or a validation error. */
export type BuiltProposal = { ok: true; request: ProposedRequest } | { ok: false; error: string };

/** Split a proposal path (possibly a full URL, possibly with a query) into pieces. */
function splitPathQuery(raw: string): { pathname: string; query: Record<string, string> } {
  let work = raw.trim();
  let search = "";
  if (/^https?:\/\//i.test(work)) {
    try {
      const u = new URL(work);
      work = u.pathname;
      search = u.search.replace(/^\?/, "");
    } catch {
      // not a valid absolute URL — treat the whole thing as a path
    }
  }
  const qi = work.indexOf("?");
  if (qi >= 0) {
    search = work.slice(qi + 1);
    work = work.slice(0, qi);
  }
  if (!work.startsWith("/")) work = `/${work}`;
  return { pathname: work, query: Object.fromEntries(new URLSearchParams(search)) };
}

/** The path portion of the configured base URL (e.g. `/api/v3`), for prefix stripping. */
function basePathOf(base: string): string {
  try {
    return new URL(base).pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/** Match a concrete path against a `{param}` template; returns extracted values or null. */
function matchTemplate(template: string, concrete: string): Record<string, string> | null {
  const t = template.split("/");
  const c = concrete.split("/");
  if (t.length !== c.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < t.length; i++) {
    const slot = /^\{(.+)\}$/.exec(t[i]);
    if (slot) params[slot[1]] = decodeURIComponent(c[i] ?? "");
    else if (t[i] !== c[i]) return null;
  }
  return params;
}

/**
 * Resolve a proposed method + path to a real spec endpoint, tolerating a concrete
 * path (params filled in) or a leading base path — but never inventing one. This
 * is the hard existence check: no match means the proposal is rejected.
 */
function resolveEndpoint(
  method: HttpMethod,
  pathname: string,
  endpoints: Endpoint[],
  basePath: string
): { endpoint: Endpoint; pathParams: Record<string, string> } | null {
  const sameMethod = endpoints.filter((e) => e.method === method);
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  const candidates = new Set([pathname, trimmed]);
  // The model sometimes prepends the base path (e.g. `/api/v3/pets`); strip it.
  if (basePath && pathname.startsWith(`${basePath}/`)) {
    const stripped = pathname.slice(basePath.length);
    candidates.add(stripped);
    candidates.add(stripped.replace(/\/+$/, "") || "/");
  }

  for (const candidate of candidates) {
    const exact = sameMethod.find((e) => e.path === candidate);
    if (exact) return { endpoint: exact, pathParams: {} };
  }
  for (const candidate of candidates) {
    for (const endpoint of sameMethod) {
      const params = matchTemplate(endpoint.path, candidate);
      if (params) return { endpoint, pathParams: params };
    }
  }
  return null;
}

/**
 * Turn the model's proposeRequest tool call into a concrete request. Hard-validates
 * that the endpoint exists in the spec, then rebuilds the URL from the *configured*
 * base + the endpoint's canonical template — so a base URL the model invented (or
 * doubled up) is always discarded. Returns an error instead of a bogus request.
 */
export function buildRequestFromProposal(
  proposal: RequestProposal,
  endpoints: Endpoint[],
  context: RequestContext
): BuiltProposal {
  const method = proposal.method.toUpperCase() as HttpMethod;
  const base = (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "");
  const { pathname, query: embeddedQuery } = splitPathQuery(proposal.path);

  const resolved = resolveEndpoint(method, pathname, endpoints, basePathOf(base));
  if (!resolved) {
    return {
      ok: false,
      error: `The assistant proposed ${method} ${proposal.path}, which isn't an endpoint in the loaded spec — skipped.`
    };
  }
  const { endpoint } = resolved;

  // The model can send non-string param values (e.g. a numeric id); coerce so the
  // string-typed value map never carries a number/boolean into `.trim()` calls.
  const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

  // Extracted path params (from a concrete path) are overridden by explicit ones;
  // the model's query merges over any embedded in the path.
  const pathParams: Record<string, string> = { ...resolved.pathParams };
  for (const [name, value] of Object.entries(proposal.pathParams ?? {}))
    pathParams[name] = str(value);
  const query: Record<string, string> = { ...embeddedQuery };
  for (const [name, value] of Object.entries(proposal.query ?? {})) query[name] = str(value);

  const values = initialParamValues(endpoint.parameters);
  for (const [name, value] of Object.entries(pathParams)) values[`path:${name}`] = value;

  // Declared query params flow through values (shown in the Params tab); any
  // undeclared ones are appended to the URL as-is.
  const declaredQuery = new Set(
    endpoint.parameters.filter((p) => p.location === "query").map((p) => p.name)
  );
  const extraQuery: Record<string, string> = {};
  for (const [name, value] of Object.entries(query)) {
    if (declaredQuery.has(name)) values[`query:${name}`] = value;
    else extraQuery[name] = value;
  }

  const headers = collectHeaders(context.defaultHeaders);
  headers.Accept = "application/json";
  for (const [name, value] of Object.entries(proposal.headers ?? {})) {
    headers[name] = str(value);
    values[`header:${name}`] = str(value);
  }
  for (const param of endpoint.parameters) {
    if (param.location !== "header") continue;
    const value = values[paramKey(param)];
    if (value) headers[param.name] = value;
  }
  const cookie = cookieHeader(endpoint.parameters, values);
  if (cookie) headers.Cookie = cookie;
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }
  if (proposal.body !== undefined) headers["Content-Type"] = "application/json";

  const target: RequestTarget = { baseUrl: base, pathTemplate: endpoint.path };
  return {
    ok: true,
    request: withSpecAuth(
      {
        method,
        url: renderUrl(target, endpoint.parameters, values, extraQuery),
        headers,
        body: proposal.body,
        rationale: proposal.rationale ?? endpoint.summary,
        parameters: endpoint.parameters,
        target,
        paramValues: values
      },
      endpoint,
      context
    )
  };
}

/** The effective, comparable state of a request — used to skip no-op rebases. */
function requestSignature(request: ProposedRequest): string {
  return JSON.stringify([
    request.url,
    request.headers,
    request.target?.baseUrl ?? null,
    request.authOptions?.map((o) => [o.satisfied, o.headers, o.query, o.cookies]) ?? null
  ]);
}

/**
 * Re-ground an already-proposed request in the *current* target context so a card
 * stays live after the user changes the base URL or their credentials — without
 * losing their edits. Path/query values, the chosen auth alternative, the body,
 * and any manual header/URL edits are preserved; only the base URL and the auth
 * materialization are refreshed. Returns the SAME object when nothing changed, so
 * callers can cheaply detect a real update.
 */
export function rebaseRequest(request: ProposedRequest, context: RequestContext): ProposedRequest {
  // Refresh spec-declared auth against the latest credentials (keeps option order).
  const authOptions = request.authOptions?.length
    ? rematerializeAuthOptions(request.authOptions, context.securitySchemes, context.credentials)
    : request.authOptions;

  // Re-point the structured target at the configured base. A raw-URL edit dropped
  // the target, so that URL is left as the user set it.
  const target: RequestTarget | undefined = request.target
    ? {
        ...request.target,
        baseUrl: (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "")
      }
    : request.target;

  // Keep every existing header; only refresh the manual auth-header fallback so an
  // updated key applies. Spec auth (below) still takes precedence over it.
  const headers = { ...request.headers };
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }

  let next: ProposedRequest = { ...request, target, headers, authOptions };
  // Rebuild the URL (new base + current param values) and fold in auth query/cookies.
  next = applyParamValues(
    next,
    request.paramValues ?? initialParamValues(request.parameters ?? [])
  );
  // Reapply the chosen alternative so auth headers reflect the refreshed credentials.
  if (authOptions?.length) next = applyAuthChoice(next, request.authChoice ?? 0);

  // Nothing effectively changed → hand back the original reference.
  return requestSignature(next) === requestSignature(request) ? request : next;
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
