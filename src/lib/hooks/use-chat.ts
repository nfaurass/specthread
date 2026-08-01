import { useCallback, useRef, useState } from "react";
import { buildMockReply, runMockExecute, streamText, type TargetAuth } from "@/lib/mock/chat";
import type { ChatMessage, Endpoint, ProposedRequest } from "@/lib/types";

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

interface UseChatParams {
  endpoints: Endpoint[];
  baseUrl: string;
  auth: TargetAuth;
  stream: boolean;
}

/** Owns the conversation: message list, the composer, streaming, and execution. */
export function useChat({ endpoints, baseUrl, auth, stream }: UseChatParams) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composerValue, setComposerValue] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [runningMessageId, setRunningMessageId] = useState<string | null>(null);

  // Mirrors for a stable `confirm` — lets memoized message views skip re-renders.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const runningRef = useRef(runningMessageId);
  runningRef.current = runningMessageId;

  const send = useCallback(async () => {
    const text = composerValue.trim();
    if (!text || streaming) return;

    const userMessage: ChatMessage = { id: nextId("user"), role: "user", text };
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

    const reply = buildMockReply(text, endpoints, baseUrl, auth);
    if (stream) {
      for await (const chunk of streamText(reply.text)) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + chunk } : m))
        );
      }
    } else {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: reply.text } : m))
      );
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === assistantId ? { ...m, streaming: false, request: reply.request } : m
      )
    );
    setStreaming(false);
  }, [composerValue, streaming, endpoints, baseUrl, auth, stream]);

  // Runs (or re-runs) the proposed request. Re-running overwrites the previous
  // result; only concurrent runs of the same message are blocked.
  const confirm = useCallback(async (messageId: string) => {
    const target = messagesRef.current.find((m) => m.id === messageId);
    if (!target?.request || runningRef.current) return;

    setRunningMessageId(messageId);
    const result = await runMockExecute(target.request);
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
