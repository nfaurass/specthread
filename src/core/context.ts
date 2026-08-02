import { activeModel } from "@/lib/settings/models";
import type { HeaderPair, Settings } from "@/lib/settings/types";
import type { Credentials, SecurityScheme } from "@/lib/types";

/** A reusable auth header pre-filled onto proposed requests (manual fallback). */
export interface AuthHeader {
  name: string;
  value: string;
}

/** Everything request-building needs to turn an endpoint into a concrete call. */
export interface RequestContext {
  baseUrl: string;
  defaultHeaders: HeaderPair[];
  /** Manual header/value fallback, applied when the spec declares no scheme. */
  auth?: AuthHeader;
  /** The loaded spec's declared security schemes. */
  securitySchemes: SecurityScheme[];
  /** User-entered credentials per scheme, used to fill in spec-declared auth. */
  credentials: Credentials;
}

/** Guards the execute proxy enforces once a request actually fires. */
export interface ExecutionPolicy {
  timeoutMs: number;
  maxResponseKb: number;
  rejectPrivateHosts: boolean;
}

/** Single mapping from persisted settings to the request-building context. */
export function requestContextFromSettings(
  settings: Settings,
  baseUrl: string,
  securitySchemes: SecurityScheme[] = []
): RequestContext {
  const { authHeaderName, authHeaderValue, defaultHeaders, credentials } = settings.requests;
  const hasAuth = authHeaderValue.trim().length > 0;
  return {
    baseUrl,
    defaultHeaders,
    auth: hasAuth ? { name: authHeaderName, value: authHeaderValue } : undefined,
    securitySchemes,
    credentials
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
