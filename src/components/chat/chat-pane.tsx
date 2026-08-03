"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { type ReactNode, type Ref, useEffect, useRef } from "react";
import type { SpecEntry, StoredConversation } from "@/lib/conversations";
import type { ReferenceClick } from "@/lib/references";
import { useSettings } from "@/lib/settings/context";
import type { ChatMessage, ConversationMetrics as Metrics, ProposedRequest } from "@/lib/types";
import { ChatComposer, type ComposerHandle } from "./chat-composer";
import { ChatMessageView } from "./chat-message";
import { ConversationLanding } from "./conversation-landing";

interface ChatPaneProps {
  messages: ChatMessage[];
  metrics: Metrics;
  runningRequestId: string | null;
  composerValue: string;
  composerDisabled: boolean;
  composerPlaceholder: string;
  hasSpec: boolean;
  /** A spec is currently being loaded (e.g. after opening a saved conversation). */
  specLoading: boolean;
  modelReady: boolean;
  composerRef: Ref<ComposerHandle>;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onConfirm: (messageId: string, partId: string) => void;
  onEditRequest: (messageId: string, partId: string, request: ProposedRequest) => void;
  onReference: (ref: ReferenceClick) => void;
  /** Openable conversations for the home-page picker (no spec loaded). */
  landingConversations: StoredConversation[];
  landingSpecs: SpecEntry[];
  onOpenConversation: (conversation: StoredConversation) => void;
  onNewConversationForSpec: (specKey: string, label: string) => void;
  onDeleteConversation: (id: string) => void;
}

export function ChatPane({
  messages,
  metrics,
  runningRequestId,
  composerValue,
  composerDisabled,
  composerPlaceholder,
  hasSpec,
  specLoading,
  modelReady,
  composerRef,
  onComposerChange,
  onSend,
  onConfirm,
  onEditRequest,
  onReference,
  landingConversations,
  landingSpecs,
  onOpenConversation,
  onNewConversationForSpec,
  onDeleteConversation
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
        {!hasSpec ? (
          // A conversation only appears once its spec has finished loading, so the
          // two arrive together rather than showing a chat with no spec behind it.
          specLoading ? (
            <SpecLoading />
          ) : landingConversations.length > 0 ? (
            <ConversationLanding
              conversations={landingConversations}
              specs={landingSpecs}
              onOpen={onOpenConversation}
              onNew={onNewConversationForSpec}
              onDelete={onDeleteConversation}
            />
          ) : (
            <EmptyState hasSpec={false} modelReady={modelReady} />
          )
        ) : messages.length === 0 ? (
          <EmptyState hasSpec modelReady={modelReady} />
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

function SpecLoading() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <Loader2 size={20} className="animate-spin text-stone-400" />
      <p className="text-sm text-stone-600">Loading the spec…</p>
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
