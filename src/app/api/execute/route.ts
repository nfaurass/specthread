import type { ExecutionPolicy } from "@/core/context";
import { buildResult, readCappedText, serializeBody } from "@/core/execution/wire";
import { isPrivateHost } from "@/lib/server/net";
import type { ProposedRequest } from "@/lib/types";

/**
 * CORS/SSRF-guarded proxy the browser executor falls back to when it can't fire
 * a request directly. Enforces the caller's ExecutionPolicy server-side.
 */

const DEFAULT_POLICY: ExecutionPolicy = {
  timeoutMs: 8000,
  maxResponseKb: 512,
  rejectPrivateHosts: true
};

export async function POST(request: Request): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { req, policy } = extract(payload);
  if (!req) return Response.json({ error: "Malformed request." }, { status: 400 });

  let target: URL;
  try {
    target = new URL(req.url);
  } catch {
    return Response.json({ error: "Invalid request URL." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return Response.json({ error: "Only http/https URLs are allowed." }, { status: 400 });
  }
  if (policy.rejectPrivateHosts && isPrivateHost(target.hostname)) {
    return Response.json(
      { error: "Refusing to call a private or loopback host." },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
  const startedAt = Date.now();
  try {
    const res = await fetch(target, {
      method: req.method,
      // Some hosts (bot protection / CDNs) drop connections with no User-Agent;
      // provide a default the request can still override.
      headers: { "user-agent": "specthread/1.0 (+https://specthread.app)", ...req.headers },
      body: serializeBody(req),
      signal: controller.signal,
      redirect: "follow"
    });
    const text = await readCappedText(res, policy.maxResponseKb * 1024);
    return Response.json(buildResult(res, text, startedAt));
  } catch (err) {
    return Response.json({ error: describeFetchError(err) }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}

/** Surface the underlying reason a proxied fetch failed, not just a generic string. */
function describeFetchError(err: unknown): string {
  if (!(err instanceof Error)) return "Upstream request failed.";
  if (err.name === "AbortError") return "Request timed out.";
  // undici wraps the real reason (DNS/TLS/connection) in `err.cause`.
  const cause = (err as { cause?: unknown }).cause;
  const detail =
    cause instanceof Error ? cause.message : typeof cause === "string" ? cause : err.message;
  return detail ? `Upstream request failed: ${detail}` : "Upstream request failed.";
}

function extract(payload: unknown): { req?: ProposedRequest; policy: ExecutionPolicy } {
  if (typeof payload !== "object" || payload === null) return { policy: DEFAULT_POLICY };
  const body = payload as Record<string, unknown>;
  const policy: ExecutionPolicy = {
    ...DEFAULT_POLICY,
    ...(typeof body.policy === "object" && body.policy ? body.policy : {})
  };

  const req = body.request;
  if (typeof req !== "object" || req === null) return { policy };
  const r = req as Record<string, unknown>;
  if (typeof r.url !== "string" || typeof r.method !== "string") return { policy };
  return { req: r as unknown as ProposedRequest, policy };
}
