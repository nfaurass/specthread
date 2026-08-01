"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { ConversationMetrics } from "@/components/metrics/conversation-metrics";
import { useSettings } from "@/lib/settings/context";
import type { ChatMessage, ConversationMetrics as Metrics, ProposedRequest } from "@/lib/types";
import { ChatComposer } from "./chat-composer";
import { ChatMessageView } from "./chat-message";

interface ChatPaneProps {
  messages: ChatMessage[];
  metrics: Metrics;
  runningMessageId: string | null;
  composerValue: string;
  composerDisabled: boolean;
  composerPlaceholder: string;
  hasSpec: boolean;
  modelReady: boolean;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onConfirm: (messageId: string) => void;
  onEditRequest: (messageId: string, request: ProposedRequest) => void;
}

export function ChatPane({
  messages,
  metrics,
  runningMessageId,
  composerValue,
  composerDisabled,
  composerPlaceholder,
  hasSpec,
  modelReady,
  onComposerChange,
  onSend,
  onConfirm,
  onEditRequest
}: ChatPaneProps) {
  const { settings } = useSettings();
  const scrollRef = useRef<HTMLDivElement>(null);
  // Stick to the bottom only while the user is already near it.
  const stickRef = useRef(true);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  // Instant scroll (no competing smooth animations on every streamed token).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0) return;
    if (messages[messages.length - 1]?.role === "user") stickRef.current = true;
    if (stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const showMetrics = settings.metrics.show && messages.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-6 pb-12"
      >
        {messages.length === 0 ? (
          <EmptyState hasSpec={hasSpec} modelReady={modelReady} />
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-6 py-6">
            {messages.map((message) => (
              <ChatMessageView
                key={message.id}
                message={message}
                running={runningMessageId === message.id}
                onConfirm={onConfirm}
                onEditRequest={onEditRequest}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-5xl px-6 space-y-4 pb-5">
        <ChatComposer
          value={composerValue}
          disabled={composerDisabled}
          placeholder={composerPlaceholder}
          onChange={onComposerChange}
          onSend={onSend}
        />
        {showMetrics && <ConversationMetrics metrics={metrics} />}
      </div>
    </div>
  );
}

function EmptyState({ hasSpec, modelReady }: { hasSpec: boolean; modelReady: boolean }) {
  if (!hasSpec) {
    return (
      <EmptyMessage title="Load a spec to get started">
        Once a spec is loaded, I can answer questions about its endpoints and propose concrete
        requests — you stay in control of what actually runs.
      </EmptyMessage>
    );
  }
  if (!modelReady) {
    return (
      <EmptyMessage title="No model is ready yet">
        Add an API key for a provider in{" "}
        <Link href="/settings" className="font-medium text-accent hover:underline">
          Settings
        </Link>
        , then pick a model under the message box to start chatting.
      </EmptyMessage>
    );
  }
  return (
    <EmptyMessage title="Ask about the API">
      Try “create a pet” or “list all orders”. I'll ground answers in the loaded endpoints and draft
      a request you can confirm.
    </EmptyMessage>
  );
}

function EmptyMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
      <p className="text-sm font-medium text-stone-600">{title}</p>
      <p className="max-w-sm text-xs leading-relaxed text-stone-600">{children}</p>
    </div>
  );
}
