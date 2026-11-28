import type { ExecuteResult, ProposedRequest } from "@/lib/types";
import type { ExecutionPolicy } from "../context";
import type { Executor } from "./contract";
import { buildResult, errorResult, serializeBody } from "./wire";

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
    return await buildResult(res, policy.maxResponseKb * 1024, startedAt);
  } catch {
    if (controller.signal.aborted) return errorResult("The request timed out.", startedAt);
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
        isObject(data) && typeof data.error === "string" ? data.error : "The request failed.";
      return errorResult(message, startedAt);
    }
    return data as ExecuteResult;
  } catch {
    return errorResult("Couldn't run the request. Check your connection.", startedAt);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
