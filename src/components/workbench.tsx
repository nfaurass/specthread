"use client";

import { useCallback, useMemo, useRef, useState } from "react";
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
import { useChat } from "@/lib/hooks/use-chat";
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
  const chat = useChat({
    endpoints: spec.endpoints,
    schemas,
    requestContext,
    executionPolicy,
    chatConfig
  });
  const metrics = useMemo(() => computeConversationMetrics(chat.messages), [chat.messages]);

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
      <Header />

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
          modelReady={modelReady}
          composerRef={composerRef}
          onComposerChange={chat.setComposerValue}
          onSend={() => void chat.send()}
          onConfirm={chat.confirm}
          onEditRequest={chat.editRequest}
          onReference={handleReference}
        />
      </div>
    </div>
  );
}
