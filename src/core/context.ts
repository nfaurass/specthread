import { activeModel } from "@/lib/settings/models";
import type { HeaderPair, Settings } from "@/lib/settings/types";

/** A reusable auth header pre-filled onto proposed requests. */
export interface AuthHeader {
  name: string;
  value: string;
}

/** Everything request-building needs to turn an endpoint into a concrete call. */
export interface RequestContext {
  baseUrl: string;
  defaultHeaders: HeaderPair[];
  auth?: AuthHeader;
}

/** Guards the execute proxy enforces once a request actually fires. */
export interface ExecutionPolicy {
  timeoutMs: number;
  maxResponseKb: number;
  rejectPrivateHosts: boolean;
}

/** Single mapping from persisted settings to the request-building context. */
export function requestContextFromSettings(settings: Settings, baseUrl: string): RequestContext {
  const { authHeaderName, authHeaderValue, defaultHeaders } = settings.requests;
  const hasAuth = authHeaderValue.trim().length > 0;
  return {
    baseUrl,
    defaultHeaders,
    auth: hasAuth ? { name: authHeaderName, value: authHeaderValue } : undefined
  };
}

/** Single mapping from persisted settings to the execution policy. */
export function executionPolicyFromSettings(settings: Settings): ExecutionPolicy {
  const { timeoutMs, maxResponseKb, rejectPrivateHosts } = settings.requests;
  return { timeoutMs, maxResponseKb, rejectPrivateHosts };
}

/** Everything the chat engine needs to call the active model's provider. */
export interface ChatConfig {
  providerId: string;
  apiKey: string;
  /** Provider endpoint; empty or the known default means "use the SDK default". */
  baseUrl: string;
  modelId: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

/** Resolve the active, runnable model into a chat config. Null when none is ready. */
export function chatConfigFromSettings(settings: Settings): ChatConfig | null {
  const model = activeModel(settings);
  if (!model) return null;
  const provider = settings.providers.find((p) => p.id === model.provider);
  if (!provider || provider.apiKey.trim().length === 0) return null;
  return {
    providerId: provider.id,
    apiKey: provider.apiKey,
    baseUrl: provider.baseUrl,
    modelId: model.id,
    systemPrompt: settings.systemPrompt,
    temperature: settings.generation.temperature,
    maxTokens: settings.generation.maxTokens
  };
}
