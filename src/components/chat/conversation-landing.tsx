"use client";

import { Check, ChevronRight, ExternalLink, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import {
  conversationTitle,
  relativeTime,
  type SpecEntry,
  type StoredConversation
} from "@/lib/conversations";

interface ConversationLandingProps {
  /** Openable conversations (have a saved spec + at least one message), any spec. */
  conversations: StoredConversation[];
  /** Known specs, to show each group's source link. */
  specs: SpecEntry[];
  onOpen: (conversation: StoredConversation) => void;
  onNew: (specKey: string, label: string) => void;
  onDelete: (id: string) => void;
}

interface Group {
  specKey: string;
  label: string;
  items: StoredConversation[];
}

/**
 * Home-page hub shown when no spec is loaded but there are saved conversations.
 * Grouped by spec, newest first: open one to reload its spec and resume, start a
 * fresh one for a spec, or delete. This is the only place conversations are managed.
 */
export function ConversationLanding({
  conversations,
  specs,
  onOpen,
  onNew,
  onDelete
}: ConversationLandingProps) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const specByKey = new Map(specs.map((s) => [s.key, s]));

  const groups = new Map<string, Group>();
  for (const conversation of conversations) {
    const group = groups.get(conversation.specKey) ?? {
      specKey: conversation.specKey,
      label: conversation.label,
      items: []
    };
    group.items.push(conversation);
    groups.set(conversation.specKey, group);
  }
  const ordered = [...groups.values()]
    .map((group) => ({ ...group, items: group.items.sort((a, b) => b.updatedAt - a.updatedAt) }))
    .sort((a, b) => b.items[0].updatedAt - a.items[0].updatedAt);

  return (
    <div className="mx-auto w-full max-w-2xl py-10">
      <h2 className="text-sm font-semibold text-stone-800">Pick up where you left off</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
        Your saved conversations, grouped by API. Open one to reload its spec and continue, start a
        new one, or load another spec above.
      </p>

      <div className="mt-5 flex flex-col gap-5">
        {ordered.map((group) => {
          const spec = specByKey.get(group.specKey);
          const url =
            spec && /^https?:\/\//i.test(spec.input.trim()) ? spec.input.trim() : undefined;
          return (
            <section key={group.specKey} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 px-1">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-xs font-semibold uppercase tracking-wide text-stone-500">
                    {group.label}
                  </span>
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 truncate font-mono text-[11px] text-stone-400 hover:text-accent"
                      title={url}
                    >
                      <span className="truncate">{url}</span>
                      <ExternalLink size={10} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="font-mono text-[11px] text-stone-400">pasted spec</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNew(group.specKey, group.label)}
                  title="Start a new conversation with this spec"
                  className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-medium text-stone-600 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
                >
                  <Plus size={12} />
                  New
                </button>
              </div>

              <div className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
                {group.items.map((conversation) => {
                  const confirming = confirmId === conversation.id;
                  return (
                    <div
                      key={conversation.id}
                      className="group flex items-center border-b border-line last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() => onOpen(conversation)}
                        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-sunken"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-stone-800">
                            {conversationTitle(conversation)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-stone-500">
                            {relativeTime(conversation.updatedAt)} · {conversation.messages.length}{" "}
                            messages
                          </p>
                        </div>
                        <ChevronRight
                          size={15}
                          className="shrink-0 text-stone-300 transition-colors group-hover:text-stone-500"
                        />
                      </button>
                      {confirming ? (
                        <div className="flex shrink-0 items-center gap-0.5 pr-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(conversation.id);
                              setConfirmId(null);
                            }}
                            title="Confirm delete"
                            className="rounded p-1 text-method-delete hover:bg-method-delete/10"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(null)}
                            title="Cancel"
                            className="rounded p-1 text-stone-500 hover:bg-surface-sunken"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(conversation.id)}
                          title="Delete conversation"
                          className="mr-2 shrink-0 rounded p-1 text-stone-300 opacity-0 transition hover:bg-surface-sunken hover:text-method-delete group-hover:opacity-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
