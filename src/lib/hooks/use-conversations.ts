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
  specKey: string;
  specLabel: string;

  enabled: boolean;
  keepPerSpec: number;
}

export interface UseConversations {
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;

  conversations: StoredConversation[];

  specs: SpecEntry[];
  activeId: string | null;

  newConversationForSpec: (specKey: string, label: string) => void;
  selectConversation: (id: string) => void;
  deleteConversation: (id: string) => void;

  deselect: () => void;

  recordSpec: (key: string, input: string, label: string) => void;
}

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

  const persist = useCallback((list: StoredConversation[], specList: SpecEntry[]) => {
    if (!enabledRef.current) return;
    let toWrite = list.filter((c) => c.messages.length > 0).map(sanitizeForPersist);
    for (let attempt = 0; attempt < 8; attempt++) {
      if (writeStore(toWrite, specList)) return;
      const victim = oldestEvictable(toWrite, activeIdRef.current);
      if (!victim) return;
      toWrite = toWrite.filter((c) => c.id !== victim.id);
      setConversations((prev) => prev.filter((c) => c.id !== victim.id));
    }
  }, []);

  useEffect(() => {
    const store = loadStore();
    setConversations(store.conversations);
    setSpecs(store.specs);
    setHydrated(true);
  }, []);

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

  useEffect(() => {
    if (!hydrated) return;
    setConversations((prev) => enforceRetention(prev, keepPerSpec, activeIdRef.current));
  }, [keepPerSpec, hydrated]);

  useEffect(() => {
    if (!hydrated || !enabled) return;
    const convSnapshot = conversations;
    const specSnapshot = specs;
    const timer = setTimeout(() => persist(convSnapshot, specSnapshot), PERSIST_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [conversations, specs, hydrated, enabled, persist]);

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
