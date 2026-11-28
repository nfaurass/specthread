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

  specLoading: boolean;
  modelReady: boolean;
  composerRef: Ref<ComposerHandle>;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onConfirm: (messageId: string, partId: string) => void;
  onEditRequest: (messageId: string, partId: string, request: ProposedRequest) => void;
  onReference: (ref: ReferenceClick) => void;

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

  const stickRef = useRef(true);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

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
        className="fade-edges min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pb-10"
      >
        {!hasSpec ? (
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
          <div className="mx-auto flex max-w-3xl flex-col gap-7 pb-4 pt-8">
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

      <div className="w-full px-6 pb-5">
        <div className="mx-auto max-w-3xl">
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
    </div>
  );
}

function SpecLoading() {
  return (
    <div className="flex h-full animate-fade-in flex-col items-center justify-center gap-3 text-center">
      <Loader2 size={22} className="animate-spin text-accent" />
      <p className="animate-shimmer text-sm text-stone-500">Loading your spec…</p>
    </div>
  );
}

function EmptyState({ hasSpec, modelReady }: { hasSpec: boolean; modelReady: boolean }) {
  if (!hasSpec) {
    return (
      <EmptyMessage title="Load a spec to get started">
        Once it's loaded, ask me anything about the API. I'll suggest requests, and nothing runs
        until you say so.
      </EmptyMessage>
    );
  }
  if (!modelReady) {
    return (
      <EmptyMessage title="Pick a model to start">
        Add an API key in{" "}
        <Link href="/settings" className="font-medium text-accent hover:opacity-70">
          Settings
        </Link>
        , then choose a model under the message box.
      </EmptyMessage>
    );
  }
  return (
    <EmptyMessage title="Ask about the API">
      Try “create a pet” or “list all orders”. I'll draft the request, and you decide whether to run
      it.
    </EmptyMessage>
  );
}

function EmptyMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full animate-rise flex-col items-center justify-center gap-2.5 px-8 text-center">
      <h2 className="text-[28px] font-semibold tracking-tight text-stone-900">{title}</h2>
      <p className="max-w-md text-[15px] leading-relaxed text-stone-500">{children}</p>
    </div>
  );
}
