import type { ExecuteResult, ProposedRequest } from "@/lib/types";
import type { ExecutionPolicy } from "../context";
import type { Executor } from "./contract";
import { buildResult, errorResult, readCappedText, serializeBody } from "./wire";

/**
 * Real executor. Fires the request from the browser first; on a network/CORS
 * failure it falls back to the `/api/execute` proxy, which enforces the same
 * policy server-side. A genuine HTTP response (any status) is returned as-is.
 */
export const httpExecutor: Executor = {
  async execute(request, policy) {
    const direct = await tryDirect(request, policy);
    return direct ?? proxy(request, policy);
  }
};

async function tryDirect(
  request: ProposedRequest,
  policy: ExecutionPolicy
): Promise<ExecuteResult | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), policy.timeoutMs);
  const startedAt = Date.now();
  try {
    const res = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: serializeBody(request),
      signal: controller.signal,
      redirect: "follow"
    });
    return buildResult(res, await readCappedText(res, policy.maxResponseKb * 1024), startedAt);
  } catch {
    // A timeout is a real outcome; anything else (CORS/network) falls back.
    if (controller.signal.aborted) return errorResult("Request timed out.", startedAt);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function proxy(request: ProposedRequest, policy: ExecutionPolicy): Promise<ExecuteResult> {
  const startedAt = Date.now();
  try {
    const res = await fetch("/api/execute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ request, policy })
    });
    const data: unknown = await res.json();
    if (!res.ok) {
      const message =
        isObject(data) && typeof data.error === "string" ? data.error : "Request failed.";
      return errorResult(message, startedAt);
    }
    return data as ExecuteResult;
  } catch {
    return errorResult("Couldn't execute the request (network error).", startedAt);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
