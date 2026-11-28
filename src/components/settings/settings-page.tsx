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

export function SettingsPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <Header backHref="/" />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="stagger mx-auto flex max-w-3xl flex-col gap-12 px-6 pb-20 pt-10">
          <h1 className="animate-fade-in text-[34px] font-bold tracking-tight text-stone-900">
            Settings
          </h1>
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
