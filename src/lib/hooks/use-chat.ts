import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ChatConfig,
  chatEngine,
  type ExecutionPolicy,
  executor,
  type RequestContext
} from "@/core";
import { prepareMessage } from "@/lib/references";
import type {
  AssistantPart,
  ChatError,
  ChatMessage,
  Endpoint,
  ProposedRequest,
  SchemaInfo
} from "@/lib/types";

let idCounter = 0;
// A per-load random suffix so a module reset (Fast Refresh) can't re-issue an id
// that retained React state still holds, which would collide as a duplicate key.
const idSeed = Math.random().toString(36).slice(2, 8);
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idSeed}-${idCounter}`;
}

/** Append a text delta to the trailing text part, or start a new one. */
function appendTextDelta(parts: AssistantPart[], delta: string): AssistantPart[] {
  const last = parts.at(-1);
  if (last?.type === "text") {
    return [...parts.slice(0, -1), { ...last, text: last.text + delta }];
  }
  return [...parts, { type: "text", id: nextId("part"), text: delta }];
}

/** Update the assistant message's parts in place, by id. */
function withParts(
  messages: ChatMessage[],
  id: string,
  update: (parts: AssistantPart[]) => AssistantPart[]
): ChatMessage[] {
  return messages.map((m) => (m.id === id ? { ...m, parts: update(m.parts ?? []) } : m));
}

/** Identity of a proposed request, for de-duplicating repeat proposals in a turn. */
function requestKey(request: ProposedRequest): string {
  return `${request.method} ${request.url} ${JSON.stringify(request.body ?? null)}`;
}

/** Update a single request part (by part id) within an assistant message. */
function withRequestPart(
  messages: ChatMessage[],
  messageId: string,
  partId: string,
  update: (part: Extract<AssistantPart, { type: "request" }>) => AssistantPart
): ChatMessage[] {
  return withParts(messages, messageId, (parts) =>
    parts.map((p) => (p.type === "request" && p.id === partId ? update(p) : p))
  );
}

interface UseChatParams {
  endpoints: Endpoint[];
  schemas: SchemaInfo[];
  requestContext: RequestContext;
  executionPolicy: ExecutionPolicy;
  chatConfig: ChatConfig | null;
}

/** Owns the conversation: message list, the composer, streaming, and execution. */
export function useChat({
  endpoints,
  schemas,
  requestContext,
  executionPolicy,
  chatConfig
}: UseChatParams) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composerValue, setComposerValue] = useState("");
  const [streaming, setStreaming] = useState(false);
  // The id of the single request part currently executing (only one at a time).
  const [runningRequestId, setRunningRequestId] = useState<string | null>(null);

  // Refs keep `confirm` stable so memoized message views skip re-renders.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runningRef = useRef(runningRequestId);
  runningRef.current = runningRequestId;
  const policyRef = useRef(executionPolicy);
  useEffect(() => {
    policyRef.current = executionPolicy;
  }, [executionPolicy]);

  const send = useCallback(async () => {
    if (streaming || !chatConfig) return;
    const prepared = prepareMessage(composerValue, endpoints, schemas);
    if (prepared.isEmpty) return;

    const history = messagesRef.current;
    const userMessage: ChatMessage = { id: nextId("user"), role: "user", text: prepared.text };
    const assistantId = nextId("assistant");
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      parts: [],
      streaming: true
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setComposerValue("");
    setStreaming(true);

    let error: ChatError | undefined;
    let usage: ChatMessage["usage"];
    try {
      for await (const event of chatEngine.sendTurn({
        text: prepared.text,
        endpoints,
        schemas,
        references: prepared.references,
        schemaReferences: prepared.schemaReferences,
        context: requestContext,
        history,
        config: chatConfig
      })) {
        if (event.type === "text") {
          const { delta } = event;
          setMessages((prev) =>
            withParts(prev, assistantId, (parts) => appendTextDelta(parts, delta))
          );
        } else if (event.type === "reasoning") {
          // A schema lookup — note it in the collapsed "Thinking" panel without
          // touching the visible answer (lookups are meant to be silent).
          const note = `_Looked up \`${event.lookup}\`_`;
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId || m.reasoning?.includes(note)) return m;
              return { ...m, reasoning: `${m.reasoning ? `${m.reasoning}\n\n` : ""}${note}` };
            })
          );
        } else if (event.type === "request") {
          const { request, toolCallId } = event;
          setMessages((prev) =>
            withParts(prev, assistantId, (parts) => {
              // Guard against the model emitting the same proposal twice.
              const key = requestKey(request);
              const dup = parts.some((p) => p.type === "request" && requestKey(p.request) === key);
              return dup
                ? parts
                : [...parts, { type: "request", id: nextId("part"), request, toolCallId }];
            })
          );
        } else if (event.type === "usage") {
          usage = { inputTokens: event.inputTokens, outputTokens: event.outputTokens };
        } else {
          error = event.error;
        }
      }
    } catch (err) {
      error = {
        message: "The model request failed. Please try again.",
        detail: err instanceof Error ? (err.stack ?? err.message) : String(err),
        source: "network"
      };
    }

    setMessages((prev) =>
      prev.map((m) => (m.id === assistantId ? { ...m, streaming: false, error, usage } : m))
    );
    setStreaming(false);
  }, [composerValue, streaming, endpoints, schemas, requestContext, chatConfig]);

  // Runs (or re-runs) a proposed request part. Re-running overwrites the previous
  // result; only one request runs at a time across the whole conversation.
  const confirm = useCallback(async (messageId: string, partId: string) => {
    if (runningRef.current) return;
    const message = messagesRef.current.find((m) => m.id === messageId);
    const part = message?.parts?.find((p) => p.type === "request" && p.id === partId);
    if (!part || part.type !== "request") return;

    setRunningRequestId(partId);
    const result = await executor.execute(part.request, policyRef.current);
    setMessages((prev) => withRequestPart(prev, messageId, partId, (p) => ({ ...p, result })));
    setRunningRequestId(null);
  }, []);

  /** Apply user edits to a proposed request part; clears its result so it re-runs clean. */
  const editRequest = useCallback((messageId: string, partId: string, request: ProposedRequest) => {
    setMessages((prev) =>
      withRequestPart(prev, messageId, partId, (p) => ({ ...p, request, result: undefined }))
    );
  }, []);

  return {
    messages,
    composerValue,
    setComposerValue,
    streaming,
    runningRequestId,
    send,
    confirm,
    editRequest
  };
}
