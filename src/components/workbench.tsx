"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComposerHandle } from "@/components/chat/chat-composer";
import { ChatPane } from "@/components/chat/chat-pane";
import { EndpointList, type SidebarFocus } from "@/components/endpoints/endpoint-list";
import { Header } from "@/components/layout/header";
import { SpecLoader } from "@/components/spec/spec-loader";
import {
  chatConfigFromSettings,
  executionPolicyFromSettings,
  requestContextFromSettings
} from "@/core";
import { computeSpecKey, type StoredConversation, specLabel } from "@/lib/conversations";
import { useChat } from "@/lib/hooks/use-chat";
import { useConversations } from "@/lib/hooks/use-conversations";
import { useSpec } from "@/lib/hooks/use-spec";
import { computeConversationMetrics } from "@/lib/metrics";
import type { ReferenceClick } from "@/lib/references";
import { useSettings } from "@/lib/settings/context";
import type { Endpoint, SchemaInfo } from "@/lib/types";

export function Workbench() {
  const { settings } = useSettings();
  const spec = useSpec();
  // Read the latest spec inside the stable reference handler without re-creating it.
  const specRef = useRef(spec);
  specRef.current = spec;
  const [sidebarFocus, setSidebarFocus] = useState<SidebarFocus | null>(null);
  const focusNonce = useRef(0);

  const requestContext = useMemo(
    () => requestContextFromSettings(settings, spec.baseUrl, spec.meta?.securitySchemes ?? []),
    [settings, spec.baseUrl, spec.meta]
  );
  const executionPolicy = useMemo(() => executionPolicyFromSettings(settings), [settings]);
  // A conversation can only start once a model is actually runnable (keyed provider).
  const chatConfig = useMemo(() => chatConfigFromSettings(settings), [settings]);
  const modelReady = chatConfig !== null;
  const canChat = spec.hasSpec && modelReady;

  const schemas = useMemo(() => spec.meta?.schemas ?? [], [spec.meta]);

  // Conversations are keyed to the loaded spec: opening a spec resumes its most
  // recent chat, or starts fresh. Persistence + retention are governed by settings.
  const specKey = useMemo(
    () => (spec.hasSpec ? computeSpecKey(spec.input, spec.meta) : ""),
    [spec.hasSpec, spec.input, spec.meta]
  );
  const specLabelValue = useMemo(() => specLabel(spec.input, spec.meta), [spec.input, spec.meta]);
  const convo = useConversations({
    specKey,
    specLabel: specLabelValue,
    enabled: settings.conversations.save,
    keepPerSpec: settings.conversations.keepPerSpec
  });
  const chat = useChat({
    endpoints: spec.endpoints,
    schemas,
    requestContext,
    executionPolicy,
    chatConfig,
    messages: convo.messages,
    setMessages: convo.setMessages
  });
  const metrics = useMemo(() => computeConversationMetrics(chat.messages), [chat.messages]);

  // Remember each loaded spec's source so its conversations can be reopened later
  // from the home page, without reloading the spec by hand.
  const { recordSpec } = convo;
  useEffect(() => {
    if (specKey && spec.input.trim()) recordSpec(specKey, spec.input, specLabelValue);
  }, [specKey, spec.input, specLabelValue, recordSpec]);

  // Saved conversations that can be reopened from the home page: they have messages
  // and their spec's source is known, so opening them can reload the spec.
  const landingConversations = useMemo(() => {
    const openable = new Set(convo.specs.map((s) => s.key));
    return convo.conversations.filter((c) => c.messages.length > 0 && openable.has(c.specKey));
  }, [convo.conversations, convo.specs]);

  // Open a saved conversation from the picker: make it active, then load its spec.
  // The chat only shows once the spec is ready (see ChatPane), so the two land
  // together; the spec-binding effect keeps this conversation active on load.
  const handleOpenConversation = (conversation: StoredConversation) => {
    convo.selectConversation(conversation.id);
    if (specKey === conversation.specKey && spec.hasSpec) return;
    const entry = convo.specs.find((e) => e.key === conversation.specKey);
    if (entry) {
      spec.setInput(entry.input);
      void spec.load(entry.input);
    }
  };

  // Start a fresh conversation for a spec from the picker, loading that spec.
  const handleNewConversationForSpec = (key: string, label: string) => {
    convo.newConversationForSpec(key, label);
    if (specKey === key && spec.hasSpec) return;
    const entry = convo.specs.find((e) => e.key === key);
    if (entry) {
      spec.setInput(entry.input);
      void spec.load(entry.input);
    }
  };

  // "New chat" (header): a fresh conversation with the spec already open — no reload.
  const handleNewChat = () => {
    if (specKey) convo.newConversationForSpec(specKey, specLabelValue);
  };

  // "Home" (header): unload the spec and drop back to the home page, where the
  // conversation picker and the loader live. In-place, no full reload.
  const handleHome = () => {
    convo.deselect();
    spec.reset();
  };

  const composerPlaceholder = !spec.hasSpec
    ? "Load a spec to start chatting…"
    : modelReady
      ? "Ask about the API…"
      : "Add a provider API key in Settings to start…";

  const composerRef = useRef<ComposerHandle>(null);
  const { setSelectedId } = spec;
  const handleSelectEndpoint = useCallback(
    (endpoint: Endpoint) => {
      setSelectedId(endpoint.id);
      // Insert the endpoint as a reference chip at the caret, not raw seed text.
      composerRef.current?.insertReference(endpoint);
    },
    [setSelectedId]
  );
  const handleSelectSchema = useCallback((schema: SchemaInfo) => {
    composerRef.current?.insertSchemaReference(schema);
  }, []);

  // A reference chip in a message was clicked: reveal that endpoint/schema in the
  // sidebar (switch tab, expand its group, scroll + flash it). Stable across
  // renders — it reads the current spec via a ref — so message memoization holds.
  const handleReference = useCallback((ref: ReferenceClick) => {
    const s = specRef.current;
    if (ref.kind === "endpoint") {
      const endpoint = s.endpoints.find((e) => e.method === ref.method && e.path === ref.path);
      if (!endpoint) return;
      s.setSelectedId(endpoint.id);
      if (s.collapsedTags.includes(endpoint.tag)) s.toggleTag(endpoint.tag);
      focusNonce.current += 1;
      setSidebarFocus({ kind: "endpoint", key: endpoint.id, nonce: focusNonce.current });
    } else {
      const schema = (s.meta?.schemas ?? []).find((sc) => sc.name === ref.name);
      if (!schema) return;
      focusNonce.current += 1;
      setSidebarFocus({ kind: "schema", key: schema.name, nonce: focusNonce.current });
    }
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <Header onHome={spec.hasSpec ? handleHome : undefined} />

      <SpecLoader
        value={spec.input}
        loading={spec.loading}
        error={spec.error}
        locked={spec.hasSpec}
        specMeta={spec.meta}
        baseUrl={spec.baseUrl}
        onBaseUrlChange={spec.setBaseUrl}
        onChange={spec.setInput}
        onLoad={() => void spec.load(spec.input)}
        onNewChat={handleNewChat}
      />

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-1/4 shrink-0 flex-col border-r border-line/70 bg-sidebar">
          <EndpointList
            endpoints={spec.endpoints}
            tags={spec.meta?.tags ?? []}
            schemas={spec.meta?.schemas ?? []}
            selectedId={spec.selectedId}
            collapsedTags={spec.collapsedTags}
            onSelect={handleSelectEndpoint}
            onSelectSchema={handleSelectSchema}
            onToggleTag={spec.toggleTag}
            focus={sidebarFocus}
            loading={spec.loading}
          />
        </aside>

        <ChatPane
          messages={chat.messages}
          metrics={metrics}
          runningRequestId={chat.runningRequestId}
          composerValue={chat.composerValue}
          composerDisabled={chat.streaming || !canChat}
          composerPlaceholder={composerPlaceholder}
          hasSpec={spec.hasSpec}
          specLoading={spec.loading}
          modelReady={modelReady}
          composerRef={composerRef}
          onComposerChange={chat.setComposerValue}
          onSend={() => void chat.send()}
          onConfirm={chat.confirm}
          onEditRequest={chat.editRequest}
          onReference={handleReference}
          landingConversations={landingConversations}
          landingSpecs={convo.specs}
          onOpenConversation={handleOpenConversation}
          onNewConversationForSpec={handleNewConversationForSpec}
          onDeleteConversation={convo.deleteConversation}
        />
      </div>
    </div>
  );
}
