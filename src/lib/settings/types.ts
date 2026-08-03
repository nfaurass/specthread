import type { Credentials, Provider } from "@/lib/types";

/** A configured AI provider — a built-in or a user-added custom one. */
export interface ProviderProfile {
  /** Stable id, referenced by models. Never edited after creation. */
  id: Provider;
  /** Display name shown in the UI. */
  label: string;
  apiKey: string;
  /** The provider's API endpoint, shown and editable (proxy / self-host / Azure etc). */
  baseUrl: string;
}

/** A model shown in the chat message-box picker. */
export interface ModelOption {
  id: string;
  label: string;
  /** The id of the provider this model belongs to. */
  provider: Provider;
}

/** Which items appear in the conversation metrics strip. */
export interface MetricsSettings {
  show: boolean;
  messages: boolean;
  tokens: boolean;
  requests: boolean;
  latency: boolean;
}

/** Endpoint sidebar presentation. */
export interface EndpointSettings {
  groupByTag: boolean;
  showMethodFilter: boolean;
  /** Show which named schemas each endpoint uses (and, on schemas, their users). */
  showSchemaUsage: boolean;
}

/** Chat composer behavior. */
export interface ChatSettings {
  /** Enter sends (true) or inserts a newline while ⌘/Ctrl+Enter sends (false). */
  sendOnEnter: boolean;
}

/** Conversation persistence — how chats are saved per spec and restored. */
export interface ConversationSettings {
  /** Persist conversations to this browser. Off = kept only for the session. */
  save: boolean;
  /**
   * How many conversations to keep per spec. Starting a new one past this evicts
   * the oldest. 1 means a new conversation replaces the previous for that spec.
   */
  keepPerSpec: number;
}

export interface HeaderPair {
  id: string;
  name: string;
  value: string;
}

/** Request execution + auth defaults. Timeout/size/SSRF apply once the backend lands. */
export interface RequestSettings {
  defaultHeaders: HeaderPair[];
  /** Manual header/value fallback for specs that declare no security scheme. */
  authHeaderName: string;
  authHeaderValue: string;
  /** Per-scheme credentials for spec-declared auth, keyed by the scheme's key. */
  credentials: Credentials;
  timeoutMs: number;
  maxResponseKb: number;
  rejectPrivateHosts: boolean;
}

/** LLM generation parameters. */
export interface GenerationSettings {
  temperature: number;
  maxTokens: number;
}

/** The complete, persisted settings object — the app's single source of truth. */
export interface Settings {
  providers: ProviderProfile[];
  models: ModelOption[];
  /** The default / active model id, chosen in the Models section. */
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
  // Cost-efficient tiers by default — not the heavyweight flagships.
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
