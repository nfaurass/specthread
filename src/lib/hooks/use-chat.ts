import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import {
  type ChatConfig,
  chatEngine,
  type ExecutionPolicy,
  executor,
  type RequestContext,
  rebaseRequest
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

const idSeed = Math.random().toString(36).slice(2, 8);
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idSeed}-${idCounter}`;
}

function appendTextDelta(parts: AssistantPart[], delta: string): AssistantPart[] {
  const last = parts.at(-1);
  if (last?.type === "text") {
    return [...parts.slice(0, -1), { ...last, text: last.text + delta }];
  }
  return [...parts, { type: "text", id: nextId("part"), text: delta }];
}

function appendLookup(parts: AssistantPart[], lookup: string): AssistantPart[] {
  const last = parts.at(-1);
  if (last?.type === "lookups") {
    return [...parts.slice(0, -1), { ...last, lookups: [...last.lookups, lookup] }];
  }
  return [...parts, { type: "lookups", id: nextId("part"), lookups: [lookup] }];
}

function withParts(
  messages: ChatMessage[],
  id: string,
  update: (parts: AssistantPart[]) => AssistantPart[]
): ChatMessage[] {
  return messages.map((m) => (m.id === id ? { ...m, parts: update(m.parts ?? []) } : m));
}

function requestKey(request: ProposedRequest): string {
  return `${request.method} ${request.url} ${JSON.stringify(request.body ?? null)}`;
}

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

  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
}

export function useChat({
  endpoints,
  schemas,
  requestContext,
  executionPolicy,
  chatConfig,
  messages,
  setMessages
}: UseChatParams) {
  const [composerValue, setComposerValue] = useState("");
  const [streaming, setStreaming] = useState(false);

  const [runningRequestId, setRunningRequestId] = useState<string | null>(null);

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runningRef = useRef(runningRequestId);
  runningRef.current = runningRequestId;
  const policyRef = useRef(executionPolicy);
  useEffect(() => {
    policyRef.current = executionPolicy;
  }, [executionPolicy]);

  const contextRef = useRef(requestContext);
  contextRef.current = requestContext;

  useEffect(() => {
    setMessages((prev) => {
      let anyChanged = false;
      const next = prev.map((message) => {
        const parts = message.parts;
        if (!parts?.some((p) => p.type === "request")) return message;
        let changed = false;
        const nextParts = parts.map((part) => {
          if (part.type !== "request" || part.result !== undefined) return part;
          const rebased = rebaseRequest(part.request, requestContext);
          if (rebased === part.request) return part;
          changed = true;
          return { ...part, request: rebased };
        });
        if (!changed) return message;
        anyChanged = true;
        return { ...message, parts: nextParts };
      });
      return anyChanged ? next : prev;
    });
  }, [requestContext, setMessages]);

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
          const { lookup } = event;
          setMessages((prev) =>
            withParts(prev, assistantId, (parts) => appendLookup(parts, lookup))
          );
        } else if (event.type === "request") {
          const { request, toolCallId } = event;
          setMessages((prev) =>
            withParts(prev, assistantId, (parts) => {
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
  }, [composerValue, streaming, endpoints, schemas, requestContext, chatConfig, setMessages]);

  const confirm = useCallback(
    async (messageId: string, partId: string) => {
      if (runningRef.current) return;
      const message = messagesRef.current.find((m) => m.id === messageId);
      const part = message?.parts?.find((p) => p.type === "request" && p.id === partId);
      if (!part || part.type !== "request") return;

      const request = rebaseRequest(part.request, contextRef.current);
      setRunningRequestId(partId);
      const result = await executor.execute(request, policyRef.current);
      setMessages((prev) =>
        withRequestPart(prev, messageId, partId, (p) => ({ ...p, request, result }))
      );
      setRunningRequestId(null);
    },
    [setMessages]
  );

  const editRequest = useCallback(
    (messageId: string, partId: string, request: ProposedRequest) => {
      setMessages((prev) =>
        withRequestPart(prev, messageId, partId, (p) => ({ ...p, request, result: undefined }))
      );
    },
    [setMessages]
  );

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
