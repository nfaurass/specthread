"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Popover } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings/context";
import { activeModel, usableModels } from "@/lib/settings/models";

export function ProviderSettings() {
  const { settings, patch } = useSettings();

  const providerById = useMemo(
    () => new Map(settings.providers.map((p) => [p.id, p])),
    [settings.providers]
  );

  const usable = useMemo(() => usableModels(settings), [settings]);
  const active = activeModel(settings);
  const label = active?.label ?? "No model";

  return (
    <Popover
      side="top"
      align="start"
      className="w-72"
      renderTrigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:bg-surface-muted hover:text-stone-900"
        >
          {label}
          <ChevronDown size={13} strokeWidth={2.5} className="text-stone-400" />
        </button>
      )}
    >
      {usable.length === 0 ? (
        <div className="flex flex-col gap-2 text-xs">
          <p className="leading-relaxed text-stone-600">
            No models yet. Add an API key and its models will show up here.
          </p>
          <Link href="/settings" className="font-medium text-accent transition hover:opacity-70">
            Open Settings
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-0.5">
          {usable.map((m) => {
            const on = m.id === active?.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patch({ activeModelId: m.id })}
                className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition ${
                  on ? "bg-accent-soft text-accent" : "text-stone-700 hover:bg-surface-muted"
                }`}
              >
                <span className="font-medium">{m.label}</span>
                <span className="shrink-0 text-[11px] text-stone-500">
                  {providerById.get(m.provider)?.label ?? m.provider}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Popover>
  );
}
