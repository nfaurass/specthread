import { generateText } from "ai";
import { serializeError, statusOf } from "@/core/chat/errors";
import { resolveModel } from "@/core/chat/providers";

/**
 * Verifies a provider key + model actually work, so the user isn't dropped into a
 * conversation that fails on the first message. Does the cheapest possible real
 * call (one token) and maps the provider's failure to a plain-language reason.
 */

interface VerifyPayload {
  providerId?: string;
  apiKey?: string;
  baseUrl?: string;
  modelId?: string;
}

export async function POST(request: Request): Promise<Response> {
  let payload: VerifyPayload;
  try {
    payload = (await request.json()) as VerifyPayload;
  } catch {
    return Response.json({ ok: false, message: "Invalid request." });
  }

  const providerId = payload.providerId?.trim() ?? "";
  const apiKey = payload.apiKey?.trim() ?? "";
  const baseUrl = payload.baseUrl ?? "";
  const modelId = payload.modelId?.trim() ?? "";

  if (!apiKey) return Response.json({ ok: false, message: "No API key set for this provider." });
  if (!modelId) {
    return Response.json({ ok: false, message: "Add a model for this provider before testing." });
  }

  let model: ReturnType<typeof resolveModel>;
  try {
    model = resolveModel({
      providerId,
      apiKey,
      baseUrl,
      modelId,
      systemPrompt: "",
      temperature: 0,
      maxTokens: 1
    });
  } catch (err) {
    const info = serializeError(err);
    return Response.json({
      ok: false,
      message: "Couldn't initialize this provider.",
      detail: info.detail
    });
  }

  try {
    await generateText({ model, prompt: "ping", maxOutputTokens: 1 });
    return Response.json({ ok: true, message: `${modelId} is reachable — the key works.` });
  } catch (err) {
    const status = statusOf(err);
    const info = serializeError(err);
    return Response.json({ ok: false, message: reason(status), detail: info.detail });
  }
}

/** Map a provider HTTP status to a plain-language reason. */
function reason(status: number | undefined): string {
  switch (status) {
    case 401:
      return "Invalid API key — the provider rejected it (401).";
    case 403:
      return "The key is valid but not authorized for this model (403).";
    case 404:
      return "The selected model wasn't found for this provider (404).";
    case 422:
      return "The provider rejected the request for this model (422).";
    case 429:
      return "Rate limited, or the account is out of credit/quota (429).";
    default:
      if (status && status >= 500) return `The provider is having issues (HTTP ${status}).`;
      if (status) return `The provider rejected the request (HTTP ${status}).`;
      return "Couldn't reach the provider — check the endpoint and your connection.";
  }
}
