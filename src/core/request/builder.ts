import type { Endpoint, HttpMethod, ProposedRequest, RequestTarget } from "@/lib/types";
import type { RequestContext } from "../context";
import {
  applyAuthChoice,
  buildAuthOptions,
  initialAuthChoice,
  rematerializeAuthOptions
} from "./auth";
import { applyParamValues, cookieHeader, initialParamValues, paramKey, renderUrl } from "./params";

const FALLBACK_BASE_URL = "https://api.example.com";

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

export interface RequestDraft {
  method: HttpMethod;
  url: string;
  headers: { name: string; value: string }[];
  bodyText: string;
}

export type ParseDraftResult =
  | { ok: true; request: ProposedRequest }
  | { ok: false; error: string };

function collectHeaders(rows: { name: string; value: string }[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (name) headers[name] = row.value;
  }
  return headers;
}

export function buildRequest(endpoint: Endpoint, context: RequestContext): ProposedRequest {
  const target: RequestTarget = {
    baseUrl: (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, ""),
    pathTemplate: endpoint.path
  };
  const values = initialParamValues(endpoint.parameters);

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

export interface RequestProposal {
  method: string;
  path: string;
  pathParams?: Record<string, string>;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  rationale?: string;
}

export type BuiltProposal = { ok: true; request: ProposedRequest } | { ok: false; error: string };

function splitPathQuery(raw: string): { pathname: string; query: Record<string, string> } {
  let work = raw.trim();
  let search = "";
  if (/^https?:\/\//i.test(work)) {
    try {
      const u = new URL(work);
      work = u.pathname;
      search = u.search.replace(/^\?/, "");
    } catch {}
  }
  const qi = work.indexOf("?");
  if (qi >= 0) {
    search = work.slice(qi + 1);
    work = work.slice(0, qi);
  }
  if (!work.startsWith("/")) work = `/${work}`;
  return { pathname: work, query: Object.fromEntries(new URLSearchParams(search)) };
}

function basePathOf(base: string): string {
  try {
    return new URL(base).pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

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

function resolveEndpoint(
  method: HttpMethod,
  pathname: string,
  endpoints: Endpoint[],
  basePath: string
): { endpoint: Endpoint; pathParams: Record<string, string> } | null {
  const sameMethod = endpoints.filter((e) => e.method === method);
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  const candidates = new Set([pathname, trimmed]);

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
      error: `The assistant proposed ${method} ${proposal.path}, which isn't an endpoint in the loaded spec, so it was skipped.`
    };
  }
  const { endpoint } = resolved;

  const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

  const pathParams: Record<string, string> = { ...resolved.pathParams };
  for (const [name, value] of Object.entries(proposal.pathParams ?? {}))
    pathParams[name] = str(value);
  const query: Record<string, string> = { ...embeddedQuery };
  for (const [name, value] of Object.entries(proposal.query ?? {})) query[name] = str(value);

  const values = initialParamValues(endpoint.parameters);
  for (const [name, value] of Object.entries(pathParams)) values[`path:${name}`] = value;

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

function requestSignature(request: ProposedRequest): string {
  return JSON.stringify([
    request.url,
    request.headers,
    request.target?.baseUrl ?? null,
    request.authOptions?.map((o) => [o.satisfied, o.headers, o.query, o.cookies]) ?? null
  ]);
}

export function rebaseRequest(request: ProposedRequest, context: RequestContext): ProposedRequest {
  const authOptions = request.authOptions?.length
    ? rematerializeAuthOptions(request.authOptions, context.securitySchemes, context.credentials)
    : request.authOptions;

  const target: RequestTarget | undefined = request.target
    ? {
        ...request.target,
        baseUrl: (context.baseUrl.trim() || FALLBACK_BASE_URL).replace(/\/+$/, "")
      }
    : request.target;

  const headers = { ...request.headers };
  if (context.auth && context.auth.value.trim().length > 0) {
    headers[context.auth.name.trim() || "Authorization"] = context.auth.value;
  }

  let next: ProposedRequest = { ...request, target, headers, authOptions };

  next = applyParamValues(
    next,
    request.paramValues ?? initialParamValues(request.parameters ?? [])
  );

  if (authOptions?.length) next = applyAuthChoice(next, request.authChoice ?? 0);

  return requestSignature(next) === requestSignature(request) ? request : next;
}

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

      target: undefined
    }
  };
}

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
