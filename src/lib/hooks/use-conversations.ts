"use client";

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { enforceRetention, makeConversation, oldestEvictable } from "@/lib/conversations/helpers";
import { loadStore, sanitizeForPersist, writeStore } from "@/lib/conversations/storage";
import type { SpecEntry, StoredConversation } from "@/lib/conversations/types";
import type { ChatMessage } from "@/lib/types";

const EMPTY: ChatMessage[] = [];
const PERSIST_DEBOUNCE_MS = 400;

interface UseConversationsParams {
  /** Identity of the loaded spec; empty string when no spec is loaded. */
  specKey: string;
  specLabel: string;
  /** Persist to storage (false = session-only, still switchable in memory). */
  enabled: boolean;
  keepPerSpec: number;
}

export interface UseConversations {
  /** Messages of the active conversation — drives `useChat`. */
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  /** Every stored conversation (all specs); filter by spec in the UI. */
  conversations: StoredConversation[];
  /** Known specs, so a saved conversation can reload its spec on open. */
  specs: SpecEntry[];
  activeId: string | null;
  /** Start (or reuse an empty) conversation for a given spec and make it active. */
  newConversationForSpec: (specKey: string, label: string) => void;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  /** Clear the active conversation (used when returning to the home page). */
  deselect: () => void;
  /** Remember the current spec's source so its conversations can be reopened. */
  recordSpec: (key: string, input: string, label: string) => void;
}

/**
 * Owns spec-scoped conversation persistence: loads the store, binds an active
 * conversation to the current spec (resume or start fresh), and saves changes with
 * retention + quota handling. `useChat` treats `messages`/`setMessages` as its
 * controlled state, so all its streaming/execution logic is unchanged.
 */
export function useConversations({
  specKey,
  specLabel,
  enabled,
  keepPerSpec
}: UseConversationsParams): UseConversations {
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [specs, setSpecs] = useState<SpecEntry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Mirror latest values into refs so the stable callbacks below never go stale.
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;
  const specsRef = useRef(specs);
  specsRef.current = specs;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const specKeyRef = useRef(specKey);
  specKeyRef.current = specKey;
  const specLabelRef = useRef(specLabel);
  specLabelRef.current = specLabel;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const keepPerSpecRef = useRef(keepPerSpec);
  keepPerSpecRef.current = keepPerSpec;

  // Write the store, shedding the oldest conversations if we hit the quota so a
  // single huge one can never wedge persistence for everything else.
  const persist = useCallback((list: StoredConversation[], specList: SpecEntry[]) => {
    if (!enabledRef.current) return;
    let toWrite = list.filter((c) => c.messages.length > 0).map(sanitizeForPersist);
    for (let attempt = 0; attempt < 8; attempt++) {
      if (writeStore(toWrite, specList)) return;
      const victim = oldestEvictable(toWrite, activeIdRef.current);
      if (!victim) return; // nothing left safe to drop — give up quietly
      toWrite = toWrite.filter((c) => c.id !== victim.id);
      setConversations((prev) => prev.filter((c) => c.id !== victim.id));
    }
  }, []);

  // Load once on the client.
  useEffect(() => {
    const store = loadStore();
    setConversations(store.conversations);
    setSpecs(store.specs);
    setHydrated(true);
  }, []);

  // Bind the active conversation to the current spec: resume its most recent chat,
  // or start a fresh one. No-ops while no spec is loaded or already on this spec.
  useEffect(() => {
    if (!hydrated || !specKey) return;
    const active = conversationsRef.current.find((c) => c.id === activeIdRef.current);
    if (active && active.specKey === specKey) return;

    const latest = conversationsRef.current
      .filter((c) => c.specKey === specKey && c.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (latest) {
      setActiveId(latest.id);
      return;
    }
    const fresh = makeConversation(specKey, specLabelRef.current);
    setConversations((prev) => [...prev, fresh]);
    setActiveId(fresh.id);
  }, [specKey, hydrated]);

  // Re-apply retention when the user lowers "keep per spec".
  useEffect(() => {
    if (!hydrated) return;
    setConversations((prev) => enforceRetention(prev, keepPerSpec, activeIdRef.current));
  }, [keepPerSpec, hydrated]);

  // Debounced persistence after changes settle. Depends on `conversations`/`specs`
  // so a change reschedules the write; the captured snapshots are what get saved.
  useEffect(() => {
    if (!hydrated || !enabled) return;
    const convSnapshot = conversations;
    const specSnapshot = specs;
    const timer = setTimeout(() => persist(convSnapshot, specSnapshot), PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [conversations, specs, hydrated, enabled, persist]);

  // Flush on tab hide / unload so the last edits survive the debounce window.
  useEffect(() => {
    if (!enabled) return;
    const flush = () => persist(conversationsRef.current, specsRef.current);
    const onHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [enabled, persist]);

  const messages = useMemo(
    () => conversations.find((c) => c.id === activeId)?.messages ?? EMPTY,
    [conversations, activeId]
  );

  // Route `useChat`'s message updates into the active conversation record.
  const setMessages = useCallback<Dispatch<SetStateAction<ChatMessage[]>>>((update) => {
    setConversations((prev) => {
      const id = activeIdRef.current;
      const idx = id ? prev.findIndex((c) => c.id === id) : -1;
      if (idx === -1) return prev;
      const conversation = prev[idx];
      const nextMessages =
        typeof update === "function"
          ? (update as (m: ChatMessage[]) => ChatMessage[])(conversation.messages)
          : update;
      if (nextMessages === conversation.messages) return prev;
      const next = [...prev];
      next[idx] = { ...conversation, messages: nextMessages, updatedAt: Date.now() };
      return next;
    });
  }, []);

  const newConversationForSpec = useCallback((key: string, label: string) => {
    if (!key) return;
    // Reuse an existing empty draft for this spec instead of stacking blanks.
    const draft = conversationsRef.current.find(
      (c) => c.specKey === key && c.messages.length === 0
    );
    if (draft) {
      setActiveId(draft.id);
      return;
    }
    const fresh = makeConversation(key, label);
    setConversations((prev) =>
      enforceRetention([...prev, fresh], keepPerSpecRef.current, fresh.id)
    );
    setActiveId(fresh.id);
  }, []);

  const selectConversation = useCallback((id: string) => {
    if (conversationsRef.current.some((c) => c.id === id)) setActiveId(id);
  }, []);

  const deselect = useCallback(() => setActiveId(null), []);

  const recordSpec = useCallback((key: string, input: string, label: string) => {
    if (!key || !input) return;
    setSpecs((prev) => {
      const existing = prev.find((s) => s.key === key);
      if (existing && existing.input === input && existing.label === label) return prev;
      return [{ key, input, label, updatedAt: Date.now() }, ...prev.filter((s) => s.key !== key)];
    });
  }, []);

  const deleteConversation = useCallback((id: string) => {
    const prev = conversationsRef.current;
    const target = prev.find((c) => c.id === id);
    const next = prev.filter((c) => c.id !== id);
    if (activeIdRef.current !== id) {
      setConversations(next);
      return;
    }
    const key = target?.specKey ?? specKeyRef.current;
    const replacement = next
      .filter((c) => c.specKey === key)
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (replacement) {
      setConversations(next);
      setActiveId(replacement.id);
    } else {
      const fresh = makeConversation(key, specLabelRef.current);
      setConversations([...next, fresh]);
      setActiveId(fresh.id);
    }
  }, []);

  return {
    messages,
    setMessages,
    conversations,
    specs,
    activeId,
    newConversationForSpec,
    selectConversation,
    deleteConversation,
    deselect,
    recordSpec
  };
}
