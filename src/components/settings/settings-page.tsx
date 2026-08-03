"use client";

import { Header } from "@/components/layout/header";
import {
  ChatSection,
  ConversationsSection,
  DataSection,
  EndpointsSection,
  ModelsSection,
  PromptSection,
  ProvidersSection,
  RequestsSection
} from "./sections";

/**
 * One long scrollable page — no sub-navigation. Each concern is its own titled
 * section; the user scrolls top to bottom to configure everything.
 */
export function SettingsPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <Header backHref="/" />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-10">
          <ProvidersSection />
          <ModelsSection />
          <PromptSection />
          <ChatSection />
          <RequestsSection />
          <EndpointsSection />
          <ConversationsSection />
          <DataSection />
        </div>
      </main>
    </div>
  );
}
