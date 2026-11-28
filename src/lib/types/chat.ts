import type { HttpMethod, Parameter } from "./http";

export interface RequestAuthOption {
  schemes: string[];

  label: string;

  satisfied: boolean;
  headers: Record<string, string>;
  query: Record<string, string>;
  cookies: Record<string, string>;
}

export interface RequestTarget {
  baseUrl: string;

  pathTemplate: string;
}

export interface ProposedRequest {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: unknown;

  rationale?: string;

  parameters?: Parameter[];

  target?: RequestTarget;

  paramValues?: Record<string, string>;

  authOptions?: RequestAuthOption[];

  authChoice?: number;
}

export type MediaKind = "image" | "audio" | "video" | "pdf" | "binary";

export interface ResponseMedia {
  kind: MediaKind;

  mimeType: string;

  dataUrl: string;

  filename?: string;

  truncated: boolean;
}

export interface ExecuteResult {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: unknown;

  contentType?: string;

  media?: ResponseMedia;

  durationMs: number;

  sizeBytes: number;

  responseTokens: number;
}

export type ChatRole = "user" | "assistant";

export type ChatErrorSource = "model" | "provider" | "request" | "server" | "network" | "cutoff";

export interface ChatError {
  message: string;

  detail?: string;

  source?: ChatErrorSource;
}

export type AssistantPart =
  | { type: "text"; id: string; text: string }
  | {
      type: "lookups";
      id: string;

      lookups: string[];
    }
  | {
      type: "request";
      id: string;
      request: ProposedRequest;

      toolCallId?: string;

      result?: ExecuteResult;
    };

export interface ChatMessage {
  id: string;
  role: ChatRole;

  text: string;

  parts?: AssistantPart[];

  streaming?: boolean;

  error?: ChatError;

  usage?: { inputTokens: number; outputTokens: number };
}
