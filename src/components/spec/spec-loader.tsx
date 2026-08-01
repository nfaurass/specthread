"use client";

import { RotateCw, Settings2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  barButtonClass,
  barChipClass,
  barIconButtonClass,
  barInputClass,
  barPrimaryClass
} from "@/components/ui/control";
import { CopyButton } from "@/components/ui/copy-button";
import type { SpecMeta } from "@/lib/types";
import { ApiConfig } from "./api-config";
import { SpecDetails } from "./spec-details";

interface SpecLoaderProps {
  value: string;
  loading: boolean;
  error: string | null;
  /** True once a spec is loaded — the input locks until the page is reloaded. */
  locked: boolean;
  specMeta: SpecMeta | null;
  baseUrl: string;
  onBaseUrlChange: (url: string) => void;
  onChange: (value: string) => void;
  onLoad: () => void;
}

type Mode = "url" | "paste";

export function SpecLoader({
  value,
  loading,
  error,
  locked,
  specMeta,
  baseUrl,
  onBaseUrlChange,
  onChange,
  onLoad
}: SpecLoaderProps) {
  const [mode, setMode] = useState<Mode>("url");

  if (locked && specMeta) {
    return (
      <div className="border-b border-line/70 bg-surface">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <span className="shrink-0 text-base font-semibold text-stone-800">{specMeta.title}</span>
          <div className="flex shrink-0 items-center gap-1.5">
            {specMeta.version && <span className={barChipClass}>v{specMeta.version}</span>}
            {specMeta.openapiVersion && (
              <span className={barChipClass}>OpenAPI {specMeta.openapiVersion}</span>
            )}
            <span className={barChipClass}>{specMeta.endpointCount} endpoints</span>
            <span className={barChipClass}>{specMeta.tagCount} tags</span>
          </div>
          <div className={`${barChipClass} min-w-0 gap-1 pr-1`}>
            <code
              className="max-w-[20rem] truncate font-mono text-xs text-stone-600"
              title={baseUrl || value}
            >
              {baseUrl || value}
            </code>
            <CopyButton value={baseUrl || value} label="Copy base URL" bare className="shrink-0" />
          </div>
          <div className="flex-1" />
          <SpecDetails
            meta={specMeta}
            sourceUrl={/^https?:\/\//i.test(value) ? value : undefined}
          />
          <ApiConfig
            servers={specMeta.servers}
            baseUrl={baseUrl}
            onBaseUrlChange={onBaseUrlChange}
          />
          <SettingsLink />
          <button
            type="button"
            onClick={() => window.location.reload()}
            title="Reload the page to load a different spec"
            className={barButtonClass}
          >
            <RotateCw size={14} />
            Change spec
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-line bg-surface">
      <div className="flex items-start gap-3 px-4 py-2.5">
        <ModeToggle mode={mode} onChange={setMode} />

        {mode === "url" ? (
          <input
            id="spec-input"
            type="url"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onLoad();
              }
            }}
            placeholder="https://api.example.com/openapi.json"
            autoComplete="off"
            spellCheck={false}
            className={`${barInputClass} flex-1`}
          />
        ) : (
          <textarea
            id="spec-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              // Cmd/Ctrl+Enter loads; plain Enter inserts a newline.
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onLoad();
              }
            }}
            rows={1}
            placeholder="Paste OpenAPI JSON or YAML…  (⌘/Ctrl+Enter to load)"
            autoComplete="off"
            spellCheck={false}
            className={`${barInputClass} max-h-40 min-h-8 flex-1 resize-y py-2 leading-relaxed`}
          />
        )}

        <SettingsLink />
        <button type="button" onClick={onLoad} disabled={loading} className={barPrimaryClass}>
          {loading ? "Loading…" : "Load"}
        </button>
      </div>
      {error && (
        <p className="px-4 pb-2.5 text-xs text-method-delete" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SettingsLink() {
  return (
    <Link href="/settings" title="Settings" className={barIconButtonClass}>
      <Settings2 size={15} />
    </Link>
  );
}

function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="flex h-8 shrink-0 rounded-md bg-surface-sunken p-0.5 text-xs">
      {(["url", "paste"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={`rounded px-3 font-medium uppercase transition-colors ${
            mode === m
              ? "bg-surface text-stone-800 shadow-sm"
              : "text-stone-600 hover:text-stone-700"
          }`}
        >
          {m}
        </button>
      ))}
    </div>
  );
}
