"use client";

import { ArrowUp } from "lucide-react";
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { methodPillClass, SCHEMA_PILL_CLASS } from "@/components/endpoints/method-chip";
import { ConversationMetrics } from "@/components/metrics/conversation-metrics";
import {
  parseComposer,
  referenceToken,
  schemaReferenceToken,
  TOKEN_AT_END
} from "@/lib/references";
import { useSettings } from "@/lib/settings/context";
import type { Endpoint, ConversationMetrics as Metrics, SchemaInfo } from "@/lib/types";
import { ProviderSettings } from "./provider-settings";

export interface ComposerHandle {
  insertReference: (endpoint: Endpoint) => void;
  insertSchemaReference: (schema: SchemaInfo) => void;
}

interface ChatComposerProps {
  value: string;
  disabled: boolean;
  placeholder: string;
  metrics: Metrics;
  showMetrics: boolean;
  onChange: (value: string) => void;
  onSend: () => void;
}

const MAX_HEIGHT = 200;

// Identical typography for the textarea and its highlight backdrop so glyphs
// line up exactly — any drift here would misalign the reference pills. Pills
// only change color/background (never weight/size/padding), which keeps every
// character the same width as in the textarea underneath.
const TYPO = "px-1 py-1 font-sans text-sm leading-relaxed whitespace-pre-wrap break-words";

export const ChatComposer = forwardRef<ComposerHandle, ChatComposerProps>(function ChatComposer(
  { value, disabled, placeholder, metrics, showMetrics, onChange, onSend },
  ref
) {
  const { settings } = useSettings();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const pendingCaret = useRef<number | null>(null);

  useImperativeHandle(ref, () => {
    // Insert a token at the caret, padded so it never glues onto adjacent text.
    const insertToken = (token: string) => {
      const el = textareaRef.current;
      if (!el) return;
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? el.value.length;
      const before = el.value.slice(0, start);
      const after = el.value.slice(end);
      const lead = before.length > 0 && !/\s$/.test(before) ? " " : "";
      const trail = after.length === 0 || !/^\s/.test(after) ? " " : "";
      const insertion = `${lead}${token}${trail}`;
      pendingCaret.current = before.length + insertion.length;
      onChange(before + insertion + after);
      el.focus();
    };
    return {
      insertReference: (endpoint: Endpoint) => insertToken(referenceToken(endpoint)),
      insertSchemaReference: (schema: SchemaInfo) => insertToken(schemaReferenceToken(schema))
    };
  }, [onChange]);

  // Auto-grow, restore the caret after a programmatic insert, and keep the
  // backdrop scrolled in step with the textarea.
  // biome-ignore lint/correctness/useExhaustiveDependencies: value is the trigger for all of this
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    el.style.overflowY = el.scrollHeight > MAX_HEIGHT ? "auto" : "hidden";
    if (pendingCaret.current !== null) {
      el.selectionStart = el.selectionEnd = pendingCaret.current;
      pendingCaret.current = null;
    }
    syncScroll();
  }, [value]);

  function syncScroll() {
    const el = textareaRef.current;
    const backdrop = backdropRef.current;
    if (el && backdrop) {
      backdrop.scrollTop = el.scrollTop;
      backdrop.scrollLeft = el.scrollLeft;
    }
  }

  const canSend = !disabled && value.trim().length > 0;

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Backspace at the end of a token removes the whole token, so it feels atomic.
    if (e.key === "Backspace") {
      const el = textareaRef.current;
      if (el && el.selectionStart === el.selectionEnd) {
        const match = value.slice(0, el.selectionStart).match(TOKEN_AT_END);
        if (match) {
          e.preventDefault();
          const start = el.selectionStart - match[0].length;
          pendingCaret.current = start;
          onChange(value.slice(0, start) + value.slice(el.selectionStart));
          return;
        }
      }
    }
    if (e.key !== "Enter") return;
    const sends = settings.chat.sendOnEnter ? !e.shiftKey : e.metaKey || e.ctrlKey;
    if (sends) {
      e.preventDefault();
      if (canSend) onSend();
    }
  }

  return (
    <div className="w-full">
      <div className="rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-sm focus-within:border-accent/60 focus-within:ring-1 focus-within:ring-accent/15">
        <div className="relative">
          <div
            ref={backdropRef}
            aria-hidden
            className={`${TYPO} pointer-events-none absolute inset-0 z-0 overflow-hidden text-stone-800`}
          >
            <Highlighted value={value} />
          </div>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={syncScroll}
            rows={1}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            className={`${TYPO} relative z-10 w-full resize-none bg-transparent text-transparent caret-stone-800 outline-none placeholder:text-stone-600 disabled:cursor-not-allowed disabled:opacity-60`}
          />
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <ProviderSettings />
          <div className="flex min-w-0 flex-1 justify-center">
            {showMetrics && <ConversationMetrics metrics={metrics} />}
          </div>
          <button
            type="button"
            onClick={onSend}
            disabled={!canSend}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-inverse text-inverse-fg transition-colors hover:bg-inverse/85 disabled:opacity-40"
            title="Send"
            aria-label="Send message"
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </div>
  );
});

/** The painted layer behind the textarea: plain text plus colored reference pills. */
function Highlighted({ value }: { value: string }) {
  let offset = 0;
  return (
    <>
      {parseComposer(value).map((segment) => {
        const key = `${offset}:${segment.type}`;
        if (segment.type === "text") {
          offset += segment.text.length;
          return <span key={key}>{segment.text}</span>;
        }
        offset += segment.raw.length;
        const tone =
          segment.type === "endpoint" ? methodPillClass(segment.method) : SCHEMA_PILL_CLASS;
        return (
          <span key={key} className={`box-decoration-clone rounded ${tone}`}>
            {segment.raw}
          </span>
        );
      })}
      {/* Trailing zero-width space keeps a final blank line aligned. */}
      {String.fromCharCode(0x200b)}
    </>
  );
}
