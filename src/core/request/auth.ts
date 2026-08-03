import type {
  Credentials,
  Endpoint,
  ProposedRequest,
  RequestAuthOption,
  SchemeCredential,
  SecurityScheme
} from "@/lib/types";
import { cookieHeader, mergeCookie } from "./params";

/** Base64 that works both in the browser (btoa) and on the server (Buffer). */
function base64(input: string): string {
  if (typeof btoa === "function") return btoa(input);
  return Buffer.from(input, "utf-8").toString("base64");
}

interface Additions {
  headers: Record<string, string>;
  query: Record<string, string>;
  cookies: Record<string, string>;
}

/**
 * Place one scheme's credential where the spec says it goes, mutating `into`.
 * Returns whether the credential was actually filled in (used to mark an option
 * "satisfied"), so we can prefer a ready-to-run alternative and warn otherwise.
 */
function materialize(
  scheme: SecurityScheme,
  cred: SchemeCredential | undefined,
  into: Additions
): boolean {
  if (scheme.type === "apiKey") {
    const name = scheme.paramName?.trim();
    if (!name) return false;
    const value = cred?.value?.trim() ?? "";
    if (scheme.in === "query") into.query[name] = value;
    else if (scheme.in === "cookie") into.cookies[name] = value;
    else into.headers[name] = value;
    return value.length > 0;
  }

  if (scheme.type === "http" && (scheme.scheme ?? "").toLowerCase() === "basic") {
    const username = cred?.username ?? "";
    const password = cred?.password ?? "";
    if (username || password)
      into.headers.Authorization = `Basic ${base64(`${username}:${password}`)}`;
    return username.length > 0;
  }

  // http bearer, oauth2, and openIdConnect all carry a bearer token.
  const value = cred?.value?.trim() ?? "";
  if (value) into.headers.Authorization = `Bearer ${value}`;
  return value.length > 0;
}

/** A readable label for the selector: the scheme's key plus where its key travels. */
function schemeLabel(scheme: SecurityScheme): string {
  if (scheme.type === "apiKey") return `${scheme.key} (${scheme.in ?? "header"})`;
  if (scheme.type === "http" && (scheme.scheme ?? "").toLowerCase() === "basic") {
    return `${scheme.key} (basic)`;
  }
  return `${scheme.key} (bearer)`;
}

/**
 * Turn an endpoint's declared security (OR of AND-lists) into concrete, ready-to-
 * apply auth options. Unknown scheme keys and empty (public) alternatives are
 * skipped, so an endpoint with no usable auth yields an empty list.
 */
export function buildAuthOptions(
  endpoint: Endpoint | undefined,
  schemes: SecurityScheme[],
  credentials: Credentials
): RequestAuthOption[] {
  const byKey = new Map(schemes.map((s) => [s.key, s]));
  const options: RequestAuthOption[] = [];

  for (const andList of endpoint?.security ?? []) {
    if (andList.length === 0) continue; // an explicitly public alternative
    const into: Additions = { headers: {}, query: {}, cookies: {} };
    const labels: string[] = [];
    let satisfied = true;

    for (const key of andList) {
      const scheme = byKey.get(key);
      if (!scheme) {
        satisfied = false;
        labels.push(key);
        continue;
      }
      satisfied = materialize(scheme, credentials[key], into) && satisfied;
      labels.push(schemeLabel(scheme));
    }

    options.push({ schemes: andList, label: labels.join(" + "), satisfied, ...into });
  }

  return options;
}

/**
 * Refresh already-built auth options against the current credentials, keeping each
 * option's schemes and label (and thus its index, so a saved `authChoice` stays
 * valid) but recomputing the materialized headers/query/cookies + `satisfied`. Used
 * to make a proposed request pick up a key the user just entered or changed.
 */
export function rematerializeAuthOptions(
  options: RequestAuthOption[],
  schemes: SecurityScheme[],
  credentials: Credentials
): RequestAuthOption[] {
  const byKey = new Map(schemes.map((s) => [s.key, s]));
  return options.map((option) => {
    const into: Additions = { headers: {}, query: {}, cookies: {} };
    let satisfied = true;
    for (const key of option.schemes) {
      const scheme = byKey.get(key);
      if (!scheme) {
        satisfied = false;
        continue;
      }
      satisfied = materialize(scheme, credentials[key], into) && satisfied;
    }
    return { schemes: option.schemes, label: option.label, satisfied, ...into };
  });
}

/** Prefer the first fully-credentialed alternative; otherwise fall back to the first. */
export function initialAuthChoice(options: RequestAuthOption[]): number {
  const ready = options.findIndex((o) => o.satisfied);
  return ready === -1 ? 0 : ready;
}

/** The auth option currently applied to a request, if any. */
export function activeAuthOption(request: ProposedRequest): RequestAuthOption | undefined {
  return request.authOptions?.[request.authChoice ?? 0];
}

/** Rewrite a URL's auth query params to match the chosen option (others removed). */
function setAuthQuery(
  url: string,
  options: RequestAuthOption[],
  chosen?: RequestAuthOption
): string {
  try {
    const u = new URL(url);
    for (const option of options) {
      for (const name of Object.keys(option.query)) u.searchParams.delete(name);
    }
    for (const [name, value] of Object.entries(chosen?.query ?? {})) {
      if (value) u.searchParams.set(name, value);
    }
    return u.toString();
  } catch {
    return url; // relative/invalid URL — leave untouched
  }
}

/**
 * Switch which auth alternative a request uses: strip every option's contributions
 * (so no stale credential lingers), then apply the chosen one to headers, the URL
 * query, and the Cookie header. Pure — returns a new request.
 */
export function applyAuthChoice(request: ProposedRequest, choice: number): ProposedRequest {
  const options = request.authOptions ?? [];
  const chosen = options[choice];

  const headers = { ...request.headers };
  for (const option of options) {
    for (const name of Object.keys(option.headers)) delete headers[name];
  }
  if (chosen) Object.assign(headers, chosen.headers);

  // Rebuild the Cookie header from the spec's cookie params plus this option's.
  const params = request.parameters ?? [];
  if (params.some((p) => p.location === "cookie") || chosen) {
    const cookie = mergeCookie(
      cookieHeader(params, request.paramValues ?? {}),
      chosen?.cookies ?? {}
    );
    if (cookie) headers.Cookie = cookie;
    else delete headers.Cookie;
  }

  return {
    ...request,
    headers,
    url: setAuthQuery(request.url, options, chosen),
    authChoice: choice
  };
}
