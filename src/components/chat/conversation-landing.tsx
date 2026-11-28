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
  conversations: StoredConversation[];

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
    <div className="mx-auto w-full max-w-3xl animate-rise py-12">
      <h2 className="text-[28px] font-semibold tracking-tight text-stone-900">
        Pick up where you left off
      </h2>
      <p className="mt-1.5 max-w-xl text-[15px] leading-relaxed text-stone-500">
        Your saved chats, grouped by API. Open one to continue, or load a different spec above.
      </p>

      <div className="stagger mt-8 flex flex-col gap-7">
        {ordered.map((group) => {
          const spec = specByKey.get(group.specKey);
          const url =
            spec && /^https?:\/\//i.test(spec.input.trim()) ? spec.input.trim() : undefined;
          return (
            <section key={group.specKey} className="flex animate-rise flex-col gap-2.5">
              <div className="flex items-center gap-2 px-1">
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-semibold tracking-tight text-stone-900">
                    {group.label}
                  </span>
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 truncate font-mono text-[11px] text-stone-500 transition-colors hover:text-accent"
                      title={url}
                    >
                      <span className="truncate">{url}</span>
                      <ExternalLink size={10} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="font-mono text-[11px] text-stone-500">pasted spec</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNew(group.specKey, group.label)}
                  title="Start a new chat with this spec"
                  className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent transition hover:brightness-95 dark:hover:brightness-125"
                >
                  <Plus size={13} strokeWidth={2.5} />
                  New
                </button>
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-line/70 bg-surface shadow-xs">
                {group.items.map((conversation) => {
                  const confirming = confirmId === conversation.id;
                  return (
                    <div
                      key={conversation.id}
                      className="group flex items-center border-b border-line/60 transition-colors last:border-b-0 hover:bg-surface-muted"
                    >
                      <button
                        type="button"
                        onClick={() => onOpen(conversation)}
                        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left active:transform-none!"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-medium text-stone-900">
                            {conversationTitle(conversation)}
                          </p>
                          <p className="mt-0.5 text-xs text-stone-500">
                            {relativeTime(conversation.updatedAt)},{" "}
                            {conversation.messages.length === 1
                              ? "1 message"
                              : `${conversation.messages.length} messages`}
                          </p>
                        </div>
                        <ChevronRight
                          size={16}
                          strokeWidth={2.25}
                          className="shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-stone-500"
                        />
                      </button>
                      {confirming ? (
                        <div className="flex shrink-0 animate-pop items-center gap-0.5 pr-3">
                          <button
                            type="button"
                            onClick={() => {
                              onDelete(conversation.id);
                              setConfirmId(null);
                            }}
                            title="Confirm delete"
                            className="rounded-full p-1.5 text-method-delete transition hover:bg-method-delete/10"
                          >
                            <Check size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmId(null)}
                            title="Cancel"
                            className="rounded-full p-1.5 text-stone-500 transition hover:bg-black/5 dark:hover:bg-white/10"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmId(conversation.id)}
                          title="Delete chat"
                          className="mr-3 shrink-0 rounded-full p-1.5 text-stone-400 opacity-0 transition hover:bg-method-delete/10 hover:text-method-delete group-hover:opacity-100 focus-visible:opacity-100"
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
