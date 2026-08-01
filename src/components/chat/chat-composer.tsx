"use client";

import { ArrowUp } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { useSettings } from "@/lib/settings/context";
import { ProviderSettings } from "./provider-settings";

interface ChatComposerProps {
  value: string;
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onSend: () => void;
}

const MAX_HEIGHT = 200;

export function ChatComposer({
  value,
  disabled,
  placeholder,
  onChange,
  onSend
}: ChatComposerProps) {
  const { settings } = useSettings();
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-grow to fit content, up to MAX_HEIGHT — then the textarea scrolls.
  // biome-ignore lint/correctness/useExhaustiveDependencies: value is the resize trigger, not read in-body
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    el.style.overflowY = el.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
  }, [value]);

  const canSend = !disabled && value.trim().length > 0;

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter") return;
    const sends = settings.chat.sendOnEnter ? !e.shiftKey : e.metaKey || e.ctrlKey;
    if (sends) {
      e.preventDefault();
      if (canSend) onSend();
    }
  }

  return (
    <div className="w-full">
      <div className="rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-sm focus-within:border-stone-400 focus-within:ring-1 focus-within:ring-stone-300">
        <textarea
          ref={ref}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder={placeholder}
          autoComplete="off"
          disabled={disabled}
          className="w-full resize-none bg-transparent p-1 text-sm leading-relaxed outline-none placeholder:text-stone-600 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <div className="mt-1.5 flex items-center justify-between">
          <ProviderSettings />
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white transition-colors hover:bg-stone-700 disabled:opacity-40"
            title="Send"
            aria-label="Send message"
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
