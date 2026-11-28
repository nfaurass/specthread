import type { ExecutionPolicy } from "@/core/context";
import { buildResult, serializeBody } from "@/core/execution/wire";
import { isPrivateHost } from "@/lib/server/net";
import type { ProposedRequest } from "@/lib/types";

const DEFAULT_POLICY: ExecutionPolicy = {
  timeoutMs: 8000,
  maxResponseKb: 2048,
  rejectPrivateHosts: true
};

export async function POST(request: Request): Promise<Response> {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Couldn't read that request." }, { status: 400 });
  }

  const { req, policy } = extract(payload);
  if (!req) return Response.json({ error: "That request isn't valid." }, { status: 400 });

  let target: URL;
  try {
    target = new URL(req.url);
  } catch {
    return Response.json({ error: "That URL isn't valid." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return Response.json({ error: "Only http and https URLs work." }, { status: 400 });
  }
  if (policy.rejectPrivateHosts && isPrivateHost(target.hostname)) {
    return Response.json({ error: "Can't call a private or local address." }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
  const startedAt = Date.now();
  try {
    const res = await fetch(target, {
      method: req.method,

      headers: { "user-agent": "specthread/1.0 (+https://specthread.app)", ...req.headers },
      body: serializeBody(req),
      signal: controller.signal,
      redirect: "follow"
    });
    return Response.json(await buildResult(res, policy.maxResponseKb * 1024, startedAt));
  } catch (err) {
    return Response.json({ error: describeFetchError(err) }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}

function describeFetchError(err: unknown): string {
  if (!(err instanceof Error)) return "The request failed.";
  if (err.name === "AbortError") return "The request timed out.";

  const cause = (err as { cause?: unknown }).cause;
  const detail =
    cause instanceof Error ? cause.message : typeof cause === "string" ? cause : err.message;
  return detail ? `The request failed: ${detail}` : "The request failed.";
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
