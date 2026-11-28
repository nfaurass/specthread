import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import type { ChatConfig } from "../context";

const KNOWN_DEFAULTS: Record<string, string> = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
  google: "https://generativelanguage.googleapis.com/v1beta",
  mistral: "https://api.mistral.ai/v1"
};

function overrideBaseUrl(providerId: string, baseUrl: string): string | undefined {
  const trimmed = baseUrl.trim();
  if (!trimmed || trimmed === KNOWN_DEFAULTS[providerId]) return undefined;
  return trimmed;
}

export function resolveModel(config: ChatConfig): LanguageModel {
  const { providerId, apiKey, modelId } = config;
  const baseURL = overrideBaseUrl(providerId, config.baseUrl);

  switch (providerId) {
    case "mistral":
      return createMistral({ apiKey, baseURL })(modelId);
    case "anthropic":
      return createAnthropic({ apiKey, baseURL })(modelId);
    case "openai":
      return createOpenAI({ apiKey, baseURL })(modelId);
    case "google":
      return createGoogleGenerativeAI({ apiKey, baseURL })(modelId);
    default:
      return createOpenAICompatible({ name: providerId, apiKey, baseURL: config.baseUrl.trim() })(
        modelId
      );
  }
}
