import type {
  Credentials,
  Endpoint,
  ProposedRequest,
  RequestAuthOption,
  SchemeCredential,
  SecurityScheme
} from "@/lib/types";
import { cookieHeader, mergeCookie } from "./params";

function base64(input: string): string {
  if (typeof btoa === "function") return btoa(input);
  return Buffer.from(input, "utf-8").toString("base64");
}

interface Additions {
  headers: Record<string, string>;
  query: Record<string, string>;
  cookies: Record<string, string>;
}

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

  const value = cred?.value?.trim() ?? "";
  if (value) into.headers.Authorization = `Bearer ${value}`;
  return value.length > 0;
}

function schemeLabel(scheme: SecurityScheme): string {
  if (scheme.type === "apiKey") return `${scheme.key} (${scheme.in ?? "header"})`;
  if (scheme.type === "http" && (scheme.scheme ?? "").toLowerCase() === "basic") {
    return `${scheme.key} (basic)`;
  }
  return `${scheme.key} (bearer)`;
}

export function buildAuthOptions(
  endpoint: Endpoint | undefined,
  schemes: SecurityScheme[],
  credentials: Credentials
): RequestAuthOption[] {
  const byKey = new Map(schemes.map((s) => [s.key, s]));
  const options: RequestAuthOption[] = [];

  for (const andList of endpoint?.security ?? []) {
    if (andList.length === 0) continue;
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

export function initialAuthChoice(options: RequestAuthOption[]): number {
  const ready = options.findIndex((o) => o.satisfied);
  return ready === -1 ? 0 : ready;
}

export function activeAuthOption(request: ProposedRequest): RequestAuthOption | undefined {
  return request.authOptions?.[request.authChoice ?? 0];
}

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
    return url;
  }
}

export function applyAuthChoice(request: ProposedRequest, choice: number): ProposedRequest {
  const options = request.authOptions ?? [];
  const chosen = options[choice];

  const headers = { ...request.headers };
  for (const option of options) {
    for (const name of Object.keys(option.headers)) delete headers[name];
  }
  if (chosen) Object.assign(headers, chosen.headers);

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
