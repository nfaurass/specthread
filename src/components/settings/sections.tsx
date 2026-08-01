"use client";

import { Download, Plus, Trash2, Upload } from "lucide-react";
import { useId, useRef } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { Toggle } from "@/components/ui/toggle";
import { estimateTokens } from "@/lib/metrics";
import { useSettings } from "@/lib/settings/context";
import type { HeaderPair, ModelOption, ProviderProfile } from "@/lib/settings/types";
import { controlClass, newId, Section, SettingRow } from "./controls";

export function ProvidersSection() {
  const { settings, patch } = useSettings();
  const { providers } = settings;

  const setProviders = (next: ProviderProfile[]) => patch({ providers: next });
  const setProvider = (id: string, partial: Partial<ProviderProfile>) =>
    setProviders(providers.map((p) => (p.id === id ? { ...p, ...partial } : p)));
  const addProvider = () =>
    setProviders([
      ...providers,
      { id: `provider-${newId().slice(0, 8)}`, label: "Custom provider", apiKey: "", baseUrl: "" }
    ]);
  const removeProvider = (id: string) => setProviders(providers.filter((p) => p.id !== id));

  return (
    <Section
      title="Providers"
      description="Built-in and custom AI providers. Keys are saved to this browser's local storage — anyone with access to this device can read them."
    >
      <div className="grid grid-cols-[9rem_1fr_1fr_2rem] items-center gap-3 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-stone-500">
        <span>Provider</span>
        <span>API key</span>
        <span>Base URL</span>
        <span />
      </div>
      {providers.map((p) => (
        <div key={p.id} className="grid grid-cols-[9rem_1fr_1fr_2rem] items-center gap-3 px-4 py-3">
          <input
            value={p.label}
            onChange={(e) => setProvider(p.id, { label: e.target.value })}
            placeholder="Provider name"
            autoComplete="off"
            aria-label="Provider name"
            className={`${controlClass} w-full`}
          />
          <input
            type="password"
            autoComplete="off"
            value={p.apiKey}
            onChange={(e) => setProvider(p.id, { apiKey: e.target.value })}
            placeholder="sk-…"
            aria-label={`${p.label} API key`}
            className={`${controlClass} w-full font-mono`}
          />
          <input
            value={p.baseUrl}
            onChange={(e) => setProvider(p.id, { baseUrl: e.target.value })}
            placeholder="Optional override"
            autoComplete="off"
            aria-label={`${p.label} base URL`}
            className={`${controlClass} w-full font-mono`}
          />
          <button
            type="button"
            onClick={() => removeProvider(p.id)}
            title="Remove provider"
            className="mx-auto rounded-md p-1.5 text-stone-600 transition-colors hover:bg-surface-sunken hover:text-method-delete"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <div className="px-4 py-3">
        <button
          type="button"
          onClick={addProvider}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
        >
          <Plus size={14} />
          Add provider
        </button>
      </div>
    </Section>
  );
}

export function ModelsSection() {
  const { settings, patch } = useSettings();
  const { models, activeModelId } = settings;

  const setModels = (next: ModelOption[]) => patch({ models: next });
  const setModel = (i: number, partial: Partial<ModelOption>) =>
    setModels(models.map((m, idx) => (idx === i ? { ...m, ...partial } : m)));
  const addModel = () =>
    setModels([
      ...models,
      { id: `model-${newId().slice(0, 8)}`, label: "New model", provider: "anthropic" }
    ]);
  const removeModel = (i: number) => setModels(models.filter((_, idx) => idx !== i));

  return (
    <Section
      title="Models"
      description="The models offered in the picker under the chat message box. Tick one as the default."
    >
      <div className="grid grid-cols-[2rem_1fr_12rem_9rem_2rem] items-center gap-2 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-stone-500">
        <span className="text-center">Def</span>
        <span>Display name</span>
        <span>Model id</span>
        <span>Provider</span>
        <span />
      </div>
      {models.map((m, i) => (
        <div
          // Index key is intentional: model id is user-editable, so keying on it
          // would remount the row (and drop focus) on every keystroke.
          // biome-ignore lint/suspicious/noArrayIndexKey: controlled add/remove-only rows
          key={i}
          className="grid grid-cols-[2rem_1fr_12rem_9rem_2rem] items-center gap-2 px-4 py-3"
        >
          <input
            type="radio"
            name="default-model"
            checked={m.id === activeModelId}
            onChange={() => patch({ activeModelId: m.id })}
            aria-label={`Make ${m.label} the default model`}
            className="mx-auto h-4 w-4 accent-accent"
          />
          <input
            value={m.label}
            onChange={(e) => setModel(i, { label: e.target.value })}
            placeholder="Display name"
            autoComplete="off"
            className={`${controlClass} w-full`}
            aria-label="Model label"
          />
          <input
            value={m.id}
            onChange={(e) => setModel(i, { id: e.target.value })}
            placeholder="model-id"
            autoComplete="off"
            className={`${controlClass} w-full font-mono`}
            aria-label="Model id"
          />
          <select
            value={m.provider}
            onChange={(e) => setModel(i, { provider: e.target.value })}
            className={`${controlClass} w-full`}
            aria-label="Model provider"
          >
            {settings.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => removeModel(i)}
            title="Remove model"
            className="mx-auto rounded-md p-1.5 text-stone-600 hover:bg-surface-sunken hover:text-method-delete"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <div className="px-4 py-3">
        <button
          type="button"
          onClick={addModel}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
        >
          <Plus size={14} />
          Add model
        </button>
      </div>
    </Section>
  );
}

export function PromptSection() {
  const { settings, patch } = useSettings();
  const setGen = (partial: Partial<typeof settings.generation>) =>
    patch({ generation: { ...settings.generation, ...partial } });

  return (
    <Section
      title="Model behavior"
      description="The system prompt and generation parameters used when calling the model."
    >
      <SettingRow label="System prompt" htmlFor="system-prompt" stack>
        <textarea
          id="system-prompt"
          value={settings.systemPrompt}
          onChange={(e) => patch({ systemPrompt: e.target.value })}
          rows={8}
          spellCheck={false}
          autoComplete="off"
          className={`${controlClass} w-full resize-y font-mono text-xs leading-relaxed`}
        />
        <p className="mt-1.5 text-xs text-stone-600">
          ~{estimateTokens(settings.systemPrompt)} tokens
        </p>
      </SettingRow>
      <SettingRow
        label="Temperature"
        description="Higher is more creative, lower is more deterministic."
        htmlFor="temperature"
      >
        <input
          id="temperature"
          type="number"
          min={0}
          max={2}
          step={0.1}
          value={settings.generation.temperature}
          onChange={(e) => setGen({ temperature: Number(e.target.value) })}
          autoComplete="off"
          className={`${controlClass} w-24`}
        />
      </SettingRow>
      <SettingRow label="Max tokens" description="Cap on the response length." htmlFor="max-tokens">
        <input
          id="max-tokens"
          type="number"
          min={1}
          step={1}
          value={settings.generation.maxTokens}
          onChange={(e) => setGen({ maxTokens: Number(e.target.value) })}
          autoComplete="off"
          className={`${controlClass} w-24`}
        />
      </SettingRow>
    </Section>
  );
}

export function ChatSection() {
  const { settings, patch } = useSettings();

  return (
    <Section title="Chat" description="How the composer behaves.">
      <SettingRow
        label="Send on Enter"
        description="When off, Enter adds a newline and ⌘/Ctrl+Enter sends."
        htmlFor="send-on-enter"
      >
        <Toggle
          id="send-on-enter"
          checked={settings.chat.sendOnEnter}
          onChange={(v) => patch({ chat: { sendOnEnter: v } })}
        />
      </SettingRow>
    </Section>
  );
}

export function RequestsSection() {
  const { settings, patch } = useSettings();
  const r = settings.requests;
  const setReq = (partial: Partial<typeof r>) => patch({ requests: { ...r, ...partial } });

  const setHeaders = (next: HeaderPair[]) => setReq({ defaultHeaders: next });
  const setHeader = (i: number, partial: Partial<HeaderPair>) =>
    setHeaders(r.defaultHeaders.map((h, idx) => (idx === i ? { ...h, ...partial } : h)));
  const addHeader = () => setHeaders([...r.defaultHeaders, { id: newId(), name: "", value: "" }]);
  const removeHeader = (id: string) => setHeaders(r.defaultHeaders.filter((h) => h.id !== id));

  return (
    <div className="flex flex-col gap-6">
      <Section title="Default request headers" description="Attached to every proposed request.">
        {r.defaultHeaders.map((h) => (
          <div key={h.id} className="flex items-center gap-2 px-4 py-3">
            <input
              value={h.name}
              onChange={(e) => setHeader(r.defaultHeaders.indexOf(h), { name: e.target.value })}
              placeholder="Header"
              autoComplete="off"
              className={`${controlClass} flex-1 font-mono`}
              aria-label="Header name"
            />
            <input
              value={h.value}
              onChange={(e) => setHeader(r.defaultHeaders.indexOf(h), { value: e.target.value })}
              placeholder="Value"
              autoComplete="off"
              className={`${controlClass} flex-1 font-mono`}
              aria-label="Header value"
            />
            <button
              type="button"
              onClick={() => removeHeader(h.id)}
              title="Remove header"
              className="rounded-md p-1.5 text-stone-600 hover:bg-surface-sunken hover:text-method-delete"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <div className="px-4 py-3">
          <button
            type="button"
            onClick={addHeader}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
          >
            <Plus size={14} />
            Add header
          </button>
        </div>
      </Section>

      <Section
        title="Target API auth"
        description="Pre-filled onto proposed requests. The base URL is chosen from the spec bar."
      >
        <SettingRow label="Auth header name" htmlFor="auth-name">
          <input
            id="auth-name"
            value={r.authHeaderName}
            onChange={(e) => setReq({ authHeaderName: e.target.value })}
            autoComplete="off"
            className={`${controlClass} w-64 font-mono`}
          />
        </SettingRow>
        <SettingRow label="Auth header value" htmlFor="auth-value">
          <input
            id="auth-value"
            type="password"
            autoComplete="off"
            value={r.authHeaderValue}
            onChange={(e) => setReq({ authHeaderValue: e.target.value })}
            placeholder="Bearer …"
            className={`${controlClass} w-64 font-mono`}
          />
        </SettingRow>
      </Section>

      <Section
        title="Execution guards"
        description="Applied by the execute proxy once the backend is wired up."
      >
        <SettingRow label="Timeout (ms)" htmlFor="timeout">
          <input
            id="timeout"
            type="number"
            min={0}
            step={100}
            value={r.timeoutMs}
            onChange={(e) => setReq({ timeoutMs: Number(e.target.value) })}
            autoComplete="off"
            className={`${controlClass} w-28`}
          />
        </SettingRow>
        <SettingRow label="Max response (KB)" htmlFor="max-response">
          <input
            id="max-response"
            type="number"
            min={1}
            step={1}
            value={r.maxResponseKb}
            onChange={(e) => setReq({ maxResponseKb: Number(e.target.value) })}
            autoComplete="off"
            className={`${controlClass} w-28`}
          />
        </SettingRow>
        <SettingRow
          label="Reject private hosts"
          description="Block requests that resolve to private/loopback IPs (SSRF guard)."
          htmlFor="reject-private"
        >
          <Toggle
            id="reject-private"
            checked={r.rejectPrivateHosts}
            onChange={(v) => setReq({ rejectPrivateHosts: v })}
          />
        </SettingRow>
      </Section>
    </div>
  );
}

export function EndpointsSection() {
  const { settings, patch } = useSettings();
  const e = settings.endpoints;
  const setEp = (partial: Partial<typeof e>) => patch({ endpoints: { ...e, ...partial } });

  return (
    <Section title="Endpoints" description="How the endpoint list is presented.">
      <SettingRow label="Group by tag" htmlFor="group-by-tag">
        <Toggle
          id="group-by-tag"
          checked={e.groupByTag}
          onChange={(v) => setEp({ groupByTag: v })}
        />
      </SettingRow>
      <SettingRow label="Show method filters" htmlFor="method-filter">
        <Toggle
          id="method-filter"
          checked={e.showMethodFilter}
          onChange={(v) => setEp({ showMethodFilter: v })}
        />
      </SettingRow>
      <SettingRow label="Collapse groups by default" htmlFor="collapse-default">
        <Toggle
          id="collapse-default"
          checked={e.collapseGroupsByDefault}
          onChange={(v) => setEp({ collapseGroupsByDefault: v })}
        />
      </SettingRow>
    </Section>
  );
}

export function DataSection() {
  const { settings, importSettings, reset } = useSettings();
  const json = JSON.stringify(settings, null, 2);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  async function handleFile(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      if (!importSettings(parsed)) window.alert("That file isn't a valid settings export.");
    } catch {
      window.alert("Couldn't read that file as JSON.");
    }
  }

  function download() {
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "specthread-settings.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Section title="Data" description="Everything is stored in this browser's local storage.">
      <SettingRow
        label="Export settings"
        description="Copy the JSON, or download it as a file you can re-import later."
      >
        <div className="flex items-center gap-2">
          <CopyButton value={json} label="Copy settings JSON" />
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
          >
            <Download size={14} />
            Download JSON
          </button>
        </div>
      </SettingRow>
      <SettingRow
        label="Import settings"
        description="Replace all settings from an exported JSON file."
      >
        <div className="flex items-center">
          <input
            id={inputId}
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
          >
            <Upload size={14} />
            Import JSON
          </button>
        </div>
      </SettingRow>
      <SettingRow
        label="Reset to defaults"
        description="Restore every setting to its original value."
      >
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-method-delete transition-colors hover:border-method-delete/40 hover:bg-method-delete/5"
        >
          Reset all
        </button>
      </SettingRow>
    </Section>
  );
}
