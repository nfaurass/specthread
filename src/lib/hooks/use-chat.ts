import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ChatConfig,
  chatEngine,
  type ExecutionPolicy,
  executor,
  type RequestContext
} from "@/core";
import { prepareMessage } from "@/lib/references";
import type { ChatMessage, Endpoint, ProposedRequest } from "@/lib/types";

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

interface UseChatParams {
  endpoints: Endpoint[];
  requestContext: RequestContext;
  executionPolicy: ExecutionPolicy;
  chatConfig: ChatConfig | null;
}

/** Owns the conversation: message list, the composer, streaming, and execution. */
export function useChat({ endpoints, requestContext, executionPolicy, chatConfig }: UseChatParams) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composerValue, setComposerValue] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [runningMessageId, setRunningMessageId] = useState<string | null>(null);

  // Refs keep `confirm` stable so memoized message views skip re-renders.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runningRef = useRef(runningMessageId);
  runningRef.current = runningMessageId;
  const policyRef = useRef(executionPolicy);
  useEffect(() => {
    policyRef.current = executionPolicy;
  }, [executionPolicy]);

  const send = useCallback(async () => {
    if (streaming || !chatConfig) return;
    const prepared = prepareMessage(composerValue, endpoints);
    if (prepared.isEmpty) return;

    const history = messagesRef.current;
    const userMessage: ChatMessage = { id: nextId("user"), role: "user", text: prepared.text };
    const assistantId = nextId("assistant");
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      streaming: true
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setComposerValue("");
    setStreaming(true);

    let request: ProposedRequest | undefined;
    let toolCallId: string | undefined;
    let error: string | undefined;
    let usage: ChatMessage["usage"];
    try {
      for await (const event of chatEngine.sendTurn({
        text: prepared.text,
        endpoints,
        references: prepared.references,
        context: requestContext,
        history,
        config: chatConfig
      })) {
        if (event.type === "text") {
          const { delta } = event;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + delta } : m))
          );
        } else if (event.type === "reasoning") {
          // Move any pre-lookup narration into the "Thinking" panel + note the
          // lookup, and reset the answer buffer so the answer stays clean.
          const { lookup } = event;
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              const narration = m.text.trim() ? `${m.text.trim()}\n\n` : "";
              return {
                ...m,
                reasoning: `${m.reasoning ?? ""}${narration}_Looked up \`${lookup}\`_\n\n`,
                text: ""
              };
            })
          );
        } else if (event.type === "request") {
          request = event.request;
          toolCallId = event.toolCallId;
        } else if (event.type === "usage") {
          usage = { inputTokens: event.inputTokens, outputTokens: event.outputTokens };
        } else {
          error = event.message;
        }
      }
    } catch (err) {
      error = err instanceof Error ? err.message : "The model request failed. Please try again.";
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantId ? { ...m, streaming: false, request, toolCallId, error, usage } : m
      )
    );
    setStreaming(false);
  }, [composerValue, streaming, endpoints, requestContext, chatConfig]);

  // Runs (or re-runs) the proposed request. Re-running overwrites the previous
  // result; only concurrent runs of the same message are blocked.
  const confirm = useCallback(async (messageId: string) => {
    const target = messagesRef.current.find((m) => m.id === messageId);
    if (!target?.request || runningRef.current) return;

    setRunningMessageId(messageId);
    const result = await executor.execute(target.request, policyRef.current);
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, result } : m)));
    setRunningMessageId(null);
  }, []);

  /** Apply user edits to a proposed request; clears any prior result so it re-runs clean. */
  const editRequest = useCallback((messageId: string, request: ProposedRequest) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, request, result: undefined } : m))
    );
  }, []);

  return {
    messages,
    composerValue,
    setComposerValue,
    streaming,
    runningMessageId,
    send,
    confirm,
    editRequest
  };
}
