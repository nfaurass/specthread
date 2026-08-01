"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Popover } from "@/components/ui/popover";
import { useSettings } from "@/lib/settings/context";

/**
 * Model picker shown under the composer. It only offers models whose provider
 * has an API key configured — anything else can't actually run, so it's hidden.
 */
export function ProviderSettings() {
  const { settings, patch } = useSettings();

  const providerById = useMemo(
    () => new Map(settings.providers.map((p) => [p.id, p])),
    [settings.providers]
  );

  const usable = useMemo(
    () =>
      settings.models.filter((m) => (providerById.get(m.provider)?.apiKey ?? "").trim().length > 0),
    [settings.models, providerById]
  );

  const active = usable.find((m) => m.id === settings.activeModelId) ?? usable[0];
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
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-stone-600 hover:bg-surface-sunken"
        >
          {label}
          <ChevronDown size={14} className="text-stone-600" />
        </button>
      )}
    >
      {usable.length === 0 ? (
        <div className="flex flex-col gap-2 text-xs">
          <p className="leading-relaxed text-stone-600">
            No model is ready yet. Add an API key for a provider, then its models appear here.
          </p>
          <Link href="/settings" className="font-medium text-accent hover:underline">
            Open settings →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {usable.map((m) => {
            const on = m.id === active?.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => patch({ activeModelId: m.id })}
                className={`flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                  on ? "bg-accent-soft text-accent" : "text-stone-700 hover:bg-surface-sunken"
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
