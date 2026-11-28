import { activeModel } from "@/lib/settings/models";
import type { HeaderPair, Settings } from "@/lib/settings/types";
import type { Credentials, SecurityScheme } from "@/lib/types";

export interface AuthHeader {
  name: string;
  value: string;
}

export interface RequestContext {
  baseUrl: string;
  defaultHeaders: HeaderPair[];

  auth?: AuthHeader;

  securitySchemes: SecurityScheme[];

  credentials: Credentials;
}

export interface ExecutionPolicy {
  timeoutMs: number;
  maxResponseKb: number;
  rejectPrivateHosts: boolean;
}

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

export function executionPolicyFromSettings(settings: Settings): ExecutionPolicy {
  const { timeoutMs, maxResponseKb, rejectPrivateHosts } = settings.requests;
  return { timeoutMs, maxResponseKb, rejectPrivateHosts };
}

export interface ChatConfig {
  providerId: string;
  apiKey: string;

  baseUrl: string;
  modelId: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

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
