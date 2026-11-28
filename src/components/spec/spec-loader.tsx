"use client";

import { Loader2, RefreshCcw, SquarePen } from "lucide-react";
import { useState } from "react";
import {
  barButtonClass,
  barChipClass,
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

  locked: boolean;
  specMeta: SpecMeta | null;
  baseUrl: string;
  onBaseUrlChange: (url: string) => void;
  onChange: (value: string) => void;
  onLoad: () => void;

  onNewChat?: () => void;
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
  onLoad,
  onNewChat
}: SpecLoaderProps) {
  const [mode, setMode] = useState<Mode>("url");

  if (locked && specMeta) {
    return (
      <div className="animate-fade-in border-b border-line/60 bg-surface">
        <div className="flex items-center gap-3 px-5 py-2.5">
          <span className="shrink-0 text-[17px] font-semibold tracking-tight text-stone-900">
            {specMeta.title}
          </span>
          <div className={`${barChipClass} min-w-0 gap-1 pr-1.5`}>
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
            securitySchemes={specMeta.securitySchemes}
            baseUrl={baseUrl}
            onBaseUrlChange={onBaseUrlChange}
          />
          {onNewChat && (
            <button
              type="button"
              onClick={onNewChat}
              title="Start a new chat with this spec"
              className={barButtonClass}
            >
              <SquarePen size={14} />
              New chat
            </button>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    const url = /^https?:\/\//i.test(value.trim()) ? value.trim() : null;
    return (
      <div className="animate-fade-in border-b border-line/60 bg-surface">
        <div className="flex items-center gap-3 px-5 py-2.5">
          <div className="flex h-9 shrink-0 items-center gap-2">
            <Loader2 size={16} className="animate-spin text-accent" />
            <span className="animate-shimmer text-sm font-medium text-stone-600">
              Loading your spec…
            </span>
          </div>
          {url && (
            <div className={`${barChipClass} min-w-0 gap-1`}>
              <code className="max-w-[24rem] truncate font-mono text-xs text-stone-500" title={url}>
                {url}
              </code>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-line/60 bg-surface">
      <div className="flex items-start gap-3 px-5 py-3">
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
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                onLoad();
              }
            }}
            rows={1}
            placeholder="Paste your OpenAPI JSON or YAML, then press ⌘/Ctrl+Enter"
            autoComplete="off"
            spellCheck={false}
            className={`${barInputClass} max-h-40 min-h-9 flex-1 resize-y py-2 leading-relaxed`}
          />
        )}

        <button type="button" onClick={onLoad} className={barPrimaryClass}>
          <RefreshCcw size={14} />
          Load
        </button>
      </div>
      {error && (
        <p className="animate-fade-in px-5 pb-3 text-xs text-method-delete" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function ModeToggle({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="relative grid h-9 shrink-0 grid-cols-2 rounded-full bg-surface-muted p-0.5 text-[13px]">
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-surface shadow-sm ring-1 ring-black/5 transition-transform duration-300 ease-apple dark:bg-surface-sunken dark:ring-white/5 ${
          mode === "paste" ? "translate-x-full" : ""
        }`}
      />
      {(["url", "paste"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          className={`relative z-10 rounded-full px-3.5 font-medium transition-colors ${
            mode === m ? "text-stone-900" : "text-stone-600 hover:text-stone-800"
          }`}
        >
          {m === "url" ? "URL" : "Paste"}
        </button>
      ))}
    </div>
  );
}
