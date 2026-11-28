import type { Credentials, Provider } from "@/lib/types";

export interface ProviderProfile {
  id: Provider;

  label: string;
  apiKey: string;

  baseUrl: string;
}

export interface ModelOption {
  id: string;
  label: string;

  provider: Provider;
}

export interface MetricsSettings {
  show: boolean;
  messages: boolean;
  tokens: boolean;
  requests: boolean;
  latency: boolean;
}

export interface EndpointSettings {
  groupByTag: boolean;
  showMethodFilter: boolean;

  showSchemaUsage: boolean;
}

export interface ChatSettings {
  sendOnEnter: boolean;
}

export interface ConversationSettings {
  save: boolean;

  keepPerSpec: number;
}

export interface HeaderPair {
  id: string;
  name: string;
  value: string;
}

export interface RequestSettings {
  defaultHeaders: HeaderPair[];

  authHeaderName: string;
  authHeaderValue: string;

  credentials: Credentials;
  timeoutMs: number;
  maxResponseKb: number;
  rejectPrivateHosts: boolean;
}

export interface GenerationSettings {
  temperature: number;
  maxTokens: number;
}

export interface Settings {
  providers: ProviderProfile[];
  models: ModelOption[];

  activeModelId: string;
  systemPrompt: string;
  generation: GenerationSettings;
  chat: ChatSettings;
  conversations: ConversationSettings;
  metrics: MetricsSettings;
  endpoints: EndpointSettings;
  requests: RequestSettings;
}

export const DEFAULT_SYSTEM_PROMPT = `You are Specthread, an API assistant grounded in the currently loaded OpenAPI spec.

- Only reference endpoints that exist in the provided spec.
- When the user wants to act, call the proposeRequest tool with one concrete HTTP request. Never execute requests yourself — the user confirms and runs them.
- Prefer the smallest set of relevant endpoints, and ask for any missing required parameters.
- Be concise and precise.`;

export const DEFAULT_SETTINGS: Settings = {
  providers: [
    { id: "anthropic", label: "Anthropic", apiKey: "", baseUrl: "https://api.anthropic.com" },
    { id: "openai", label: "OpenAI", apiKey: "", baseUrl: "https://api.openai.com/v1" },
    {
      id: "google",
      label: "Google",
      apiKey: "",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta"
    },
    { id: "mistral", label: "Mistral", apiKey: "", baseUrl: "https://api.mistral.ai/v1" }
  ],

  models: [
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", provider: "anthropic" },
    { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "anthropic" },
    { id: "gpt-5-mini", label: "GPT-5 mini", provider: "openai" },
    { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "google" },
    { id: "mistral-small-latest", label: "Mistral Small", provider: "mistral" }
  ],
  activeModelId: "claude-haiku-4-5",
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  generation: { temperature: 0.7, maxTokens: 4096 },
  chat: { sendOnEnter: true },
  conversations: { save: true, keepPerSpec: 5 },
  metrics: { show: true, messages: true, tokens: true, requests: true, latency: true },
  endpoints: { groupByTag: true, showMethodFilter: true, showSchemaUsage: false },
  requests: {
    defaultHeaders: [],
    authHeaderName: "Authorization",
    authHeaderValue: "",
    credentials: {},
    timeoutMs: 8000,
    maxResponseKb: 2048,
    rejectPrivateHosts: true
  }
};
