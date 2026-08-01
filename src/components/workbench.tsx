"use client";

import { useCallback, useMemo } from "react";
import { ChatPane } from "@/components/chat/chat-pane";
import { EndpointList } from "@/components/endpoints/endpoint-list";
import { Header } from "@/components/layout/header";
import { SpecLoader } from "@/components/spec/spec-loader";
import { executionPolicyFromSettings, requestContextFromSettings } from "@/core";
import { seedPromptForEndpoint } from "@/lib/endpoint";
import { useChat } from "@/lib/hooks/use-chat";
import { useSpec } from "@/lib/hooks/use-spec";
import { computeConversationMetrics } from "@/lib/metrics";
import { useSettings } from "@/lib/settings/context";
import type { Endpoint } from "@/lib/types";

export function Workbench() {
  const { settings } = useSettings();
  const spec = useSpec();

  const requestContext = useMemo(
    () => requestContextFromSettings(settings, spec.baseUrl),
    [settings, spec.baseUrl]
  );
  const executionPolicy = useMemo(() => executionPolicyFromSettings(settings), [settings]);
  const chat = useChat({ endpoints: spec.endpoints, requestContext, executionPolicy });
  const metrics = useMemo(() => computeConversationMetrics(chat.messages), [chat.messages]);

  const { setSelectedId } = spec;
  const { setComposerValue } = chat;
  const handleSelectEndpoint = useCallback(
    (endpoint: Endpoint) => {
      setSelectedId(endpoint.id);
      setComposerValue(seedPromptForEndpoint(endpoint));
    },
    [setSelectedId, setComposerValue]
  );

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
            selectedId={spec.selectedId}
            collapsedTags={spec.collapsedTags}
            onSelect={handleSelectEndpoint}
            onToggleTag={spec.toggleTag}
          />
        </aside>

        <ChatPane
          messages={chat.messages}
          metrics={metrics}
          runningMessageId={chat.runningMessageId}
          composerValue={chat.composerValue}
          composerDisabled={chat.streaming}
          composerPlaceholder={
            spec.hasSpec ? "Ask about the API…" : "Load a spec to start chatting…"
          }
          hasSpec={spec.hasSpec}
          onComposerChange={chat.setComposerValue}
          onSend={() => void chat.send()}
          onConfirm={chat.confirm}
          onEditRequest={chat.editRequest}
        />
      </div>
    </div>
  );
}
