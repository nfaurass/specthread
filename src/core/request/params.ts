import type { Parameter, ProposedRequest, RequestTarget } from "@/lib/types";

/** Stable key for a parameter's value in the `paramValues` map. */
export function paramKey(param: Parameter): string {
  return `${param.location}:${param.name}`;
}

/** A runnable placeholder value for a parameter, based on its declared type. */
function placeholderForType(type: string): string {
  if (type === "integer" || type === "number") return "1";
  if (type === "boolean") return "true";
  return "value";
}

function pathPlaceholder(name: string): string {
  return name.toLowerCase().includes("name") ? "ada" : "7";
}

/** Seed values: placeholders for path + required params, empty for optional ones. */
export function initialParamValues(parameters: Parameter[]): Record<string, string> {
  const values: Record<string, string> = {};
  for (const param of parameters) {
    if (param.location === "path") values[paramKey(param)] = pathPlaceholder(param.name);
    else values[paramKey(param)] = param.required ? placeholderForType(param.type) : "";
  }
  return values;
}

/** Render a URL from a base + path template, substituting path/query param values. */
export function renderUrl(
  target: RequestTarget,
  parameters: Parameter[],
  values: Record<string, string>,
  extraQuery: Record<string, string> = {}
): string {
  let path = target.pathTemplate;
  const query = new URLSearchParams();
  for (const param of parameters) {
    const value = String(values[paramKey(param)] ?? "");
    if (param.location === "path") {
      const replacement = value.trim() === "" ? `{${param.name}}` : encodeURIComponent(value);
      path = path.replaceAll(`{${param.name}}`, replacement);
    } else if (param.location === "query" && value !== "") {
      query.set(param.name, value);
    }
  }
  for (const [name, value] of Object.entries(extraQuery)) {
    if (value) query.set(name, value);
  }
  const base = target.baseUrl.replace(/\/+$/, "");
  const search = query.toString();
  return `${base}${path}${search ? `?${search}` : ""}`;
}

/** Set/clear query params on an existing concrete URL (used when there's no target). */
function applyQueryToUrl(
  rawUrl: string,
  parameters: Parameter[],
  values: Record<string, string>,
  extraQuery: Record<string, string> = {}
): string {
  try {
    const url = new URL(rawUrl);
    for (const param of parameters) {
      if (param.location !== "query") continue;
      const value = values[paramKey(param)] ?? "";
      if (value === "") url.searchParams.delete(param.name);
      else url.searchParams.set(param.name, value);
    }
    for (const [name, value] of Object.entries(extraQuery)) {
      if (value) url.searchParams.set(name, value);
    }
    return url.toString();
  } catch {
    return rawUrl; // relative/invalid URL — leave untouched
  }
}

/** Merge extra name=value pairs into an existing `Cookie` header string. */
export function mergeCookie(
  existing: string | undefined,
  extra: Record<string, string>
): string | undefined {
  const parts = existing ? [existing] : [];
  for (const [name, value] of Object.entries(extra)) {
    if (value) parts.push(`${name}=${value}`);
  }
  return parts.length > 0 ? parts.join("; ") : undefined;
}

/** Serialize cookie-location params into a single `Cookie` header value. */
export function cookieHeader(
  parameters: Parameter[],
  values: Record<string, string>
): string | undefined {
  const parts: string[] = [];
  for (const param of parameters) {
    if (param.location !== "cookie") continue;
    const value = (values[paramKey(param)] ?? "").trim();
    if (value) parts.push(`${param.name}=${value}`);
  }
  return parts.length > 0 ? parts.join("; ") : undefined;
}

/** Rebuild a request's `url`, header params, and cookies from edited values. */
export function applyParamValues(
  request: ProposedRequest,
  values: Record<string, string>
): ProposedRequest {
  const parameters = request.parameters ?? [];
  const headers = { ...request.headers };
  // Auth from the active security option folds into the URL query and Cookie
  // header alongside the spec's own params (its headers are already set).
  const auth = request.authOptions?.[request.authChoice ?? 0];
  const authQuery = auth?.query ?? {};
  const authCookies = auth?.cookies ?? {};

  for (const param of parameters) {
    if (param.location !== "header") continue;
    const value = values[paramKey(param)] ?? "";
    if (value.trim() === "" && !param.required) delete headers[param.name];
    else headers[param.name] = value;
  }

  // Cookie params + auth cookies fold into one `Cookie` header — only touch it
  // when there's something to set, so a manual Cookie header is left alone.
  if (parameters.some((p) => p.location === "cookie") || Object.keys(authCookies).length > 0) {
    const cookie = mergeCookie(cookieHeader(parameters, values), authCookies);
    if (cookie) headers.Cookie = cookie;
    else delete headers.Cookie;
  }

  const url = request.target
    ? renderUrl(request.target, parameters, values, authQuery)
    : applyQueryToUrl(request.url, parameters, values, authQuery);
  return { ...request, url, headers, paramValues: values };
}

/**
 * Validate a value against its parameter's declared type. Returns an error
 * message, or null when valid. Optional-and-empty is always valid.
 */
export function validateParamValue(param: Parameter, value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return param.required ? "Required." : null;
  switch (param.type) {
    case "integer":
      return /^-?\d+$/.test(trimmed) ? null : "Must be a whole number.";
    case "number":
      return Number.isFinite(Number(trimmed)) ? null : "Must be a number.";
    case "boolean":
      return trimmed === "true" || trimmed === "false" ? null : 'Must be "true" or "false".';
    default:
      return null;
  }
}
