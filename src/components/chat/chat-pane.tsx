"use client";

import Link from "next/link";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
import type { ReferenceClick } from "@/lib/references";
import { useSettings } from "@/lib/settings/context";
import type { ChatMessage, ConversationMetrics as Metrics, ProposedRequest } from "@/lib/types";
import { ChatComposer, type ComposerHandle } from "./chat-composer";
import { ChatMessageView } from "./chat-message";

interface ChatPaneProps {
  messages: ChatMessage[];
  metrics: Metrics;
  runningRequestId: string | null;
  composerValue: string;
  composerDisabled: boolean;
  composerPlaceholder: string;
  hasSpec: boolean;
  modelReady: boolean;
  composerRef: Ref<ComposerHandle>;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onConfirm: (messageId: string, partId: string) => void;
  onEditRequest: (messageId: string, partId: string, request: ProposedRequest) => void;
  onReference: (ref: ReferenceClick) => void;
}

export function ChatPane({
  messages,
  metrics,
  runningRequestId,
  composerValue,
  composerDisabled,
  composerPlaceholder,
  hasSpec,
  modelReady,
  composerRef,
  onComposerChange,
  onSend,
  onConfirm,
  onEditRequest,
  onReference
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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-12"
      >
        {messages.length === 0 ? (
          <EmptyState hasSpec={hasSpec} modelReady={modelReady} />
        ) : (
          <div className="mx-auto flex max-w-5xl flex-col gap-8 py-6">
            {messages.map((message) => (
              <ChatMessageView
                key={message.id}
                message={message}
                runningRequestId={runningRequestId}
                onConfirm={onConfirm}
                onEditRequest={onEditRequest}
                onReference={onReference}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-6xl px-6 pb-5">
        <ChatComposer
          ref={composerRef}
          value={composerValue}
          disabled={composerDisabled}
          placeholder={composerPlaceholder}
          metrics={metrics}
          showMetrics={showMetrics}
          onChange={onComposerChange}
          onSend={onSend}
        />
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
