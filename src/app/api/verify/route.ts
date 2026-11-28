import { generateText } from "ai";
import { serializeError, statusOf } from "@/core/chat/errors";
import { resolveModel } from "@/core/chat/providers";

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
    return Response.json({ ok: false, message: "Couldn't read that request." });
  }

  const providerId = payload.providerId?.trim() ?? "";
  const apiKey = payload.apiKey?.trim() ?? "";
  const baseUrl = payload.baseUrl ?? "";
  const modelId = payload.modelId?.trim() ?? "";

  if (!apiKey) return Response.json({ ok: false, message: "This provider has no API key." });
  if (!modelId) {
    return Response.json({ ok: false, message: "Add a model for this provider first." });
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
      message: "Couldn't set up this provider.",
      detail: info.detail
    });
  }

  try {
    await generateText({ model, prompt: "ping", maxOutputTokens: 1 });
    return Response.json({ ok: true, message: `${modelId} works. Your key is good.` });
  } catch (err) {
    const status = statusOf(err);
    const info = serializeError(err);
    return Response.json({ ok: false, message: reason(status), detail: info.detail });
  }
}

function reason(status: number | undefined): string {
  switch (status) {
    case 401:
      return "That API key was rejected (401).";
    case 403:
      return "Your key is valid but can't use this model (403).";
    case 404:
      return "The provider doesn't have that model (404).";
    case 422:
      return "The provider didn't accept the request for this model (422).";
    case 429:
      return "You're rate limited, or out of credit (429).";
    default:
      if (status && status >= 500) return `The provider is having problems (HTTP ${status}).`;
      if (status) return `The provider didn't accept the request (HTTP ${status}).`;
      return "Couldn't reach the provider. Check the endpoint and your connection.";
  }
}
