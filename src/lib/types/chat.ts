import type { HttpMethod, Parameter } from "./http";

/**
 * One selectable authentication alternative for a request, already materialized
 * into the header/query/cookie additions it contributes. When an endpoint accepts
 * several schemes (OR), each becomes an option the user can switch between.
 */
export interface RequestAuthOption {
  /** The scheme keys ANDed together in this alternative. */
  schemes: string[];
  /** Human label for the selector, e.g. `bearerAuth` or `appId + apiKey`. */
  label: string;
  /** True when every scheme in this option has a credential filled in. */
  satisfied: boolean;
  headers: Record<string, string>;
  query: Record<string, string>;
  cookies: Record<string, string>;
}

/** Structured source for rebuilding a request's `url` from editable param values. */
export interface RequestTarget {
  /** Origin + base path the operation lives under, e.g. `https://host/api/v3`. */
  baseUrl: string;
  /** Raw path template with `{param}` slots, e.g. `/pets/{petId}`. */
  pathTemplate: string;
}

/**
 * A concrete HTTP call the model proposes via the `proposeRequest` tool. The
 * model can only *suggest* this; nothing fires until the user confirms.
 */
export interface ProposedRequest {
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: unknown;
  /** Short natural-language rationale from the assistant. */
  rationale?: string;
  /** The spec's declared parameters for this operation, shown so nothing is hidden. */
  parameters?: Parameter[];
  /** Lets the Params editor rebuild `url` from values; dropped after a raw URL edit. */
  target?: RequestTarget;
  /** Current per-parameter values, keyed `${location}:${name}`. */
  paramValues?: Record<string, string>;
  /** Auth alternatives the spec allows for this endpoint (empty when none apply). */
  authOptions?: RequestAuthOption[];
  /** Index into `authOptions` of the alternative currently applied. */
  authChoice?: number;
}

/** How a non-text response should be rendered. Extensible: add kinds as needed. */
export type MediaKind = "image" | "audio" | "video" | "pdf" | "binary";

/** A binary/media response captured as a data URL so the UI can render or offer it. */
export interface ResponseMedia {
  kind: MediaKind;
  /** The response's MIME type, e.g. `image/png`. */
  mimeType: string;
  /** `data:<mime>;base64,…` — empty when the body was too large to capture. */
  dataUrl: string;
  /** Suggested download name, from Content-Disposition or the URL. */
  filename?: string;
  /** True when the body exceeded the size cap and couldn't be fully captured. */
  truncated: boolean;
}

/** The outcome of actually executing a proposed request. */
export interface ExecuteResult {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: unknown;
  /** The response's Content-Type, when present. */
  contentType?: string;
  /** Present when the response is binary/media rather than text/JSON. */
  media?: ResponseMedia;
  /** Round-trip latency in milliseconds. */
  durationMs: number;
  /** Response body size in bytes. */
  sizeBytes: number;
  /** Estimated tokens the response body would cost as context. */
  responseTokens: number;
}

export type ChatRole = "user" | "assistant";

/**
 * Where a turn error originated, for a human-readable category in the UI.
 * "cutoff" is a soft notice (the reply was truncated), not a failure.
 */
export type ChatErrorSource = "model" | "provider" | "request" | "server" | "network" | "cutoff";

/** A rich, showable error for a failed turn — headline plus full technical detail. */
export interface ChatError {
  /** Short, human-readable summary. */
  message: string;
  /** Full technical detail (stack, provider response body, cause) for the disclosure. */
  detail?: string;
  /** Origin, used to label and explain what went wrong. */
  source?: ChatErrorSource;
}

/**
 * One ordered block of an assistant turn. A single reply interleaves prose with
 * silent lookups and any number of proposed requests, e.g.
 * text → lookups → text → request, so the model can explain each step, show what
 * it looked up, and propose a request for it — all in order, in the same answer.
 */
export type AssistantPart =
  | { type: "text"; id: string; text: string }
  | {
      /**
       * A run of silent spec/response lookups the model made back-to-back with no
       * prose between them, shown inline as one collapsible panel where they
       * happened. Consecutive lookups accrue here; the next text part ends the run,
       * so a later lookup opens a fresh group below that text. Not de-duped.
       */
      type: "lookups";
      id: string;
      /** Each lookup label, in call order, e.g. `GET /pets/{petId}` or `#Pet`. */
      lookups: string[];
    }
  | {
      type: "request";
      id: string;
      request: ProposedRequest;
      /** The provider's tool-call id — replayed into history so the loop stays coherent. */
      toolCallId?: string;
      /** Populated once the user confirms and this request runs. */
      result?: ExecuteResult;
    };

export interface ChatMessage {
  id: string;
  role: ChatRole;
  /** The message text. For assistant turns the visible content lives in `parts`. */
  text: string;
  /** Assistant turns only: ordered text + proposed-request blocks. */
  parts?: AssistantPart[];
  /** True while this assistant message is still streaming in. */
  streaming?: boolean;
  /** Set when the turn failed (provider/model/request/server error) so the UI can show it. */
  error?: ChatError;
  /** Real token usage for the turn, reported by the provider. */
  usage?: { inputTokens: number; outputTokens: number };
}
