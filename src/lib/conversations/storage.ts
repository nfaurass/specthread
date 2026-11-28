import type { AssistantPart, ChatMessage } from "@/lib/types";
import type { ConversationStore, SpecEntry, StoredConversation } from "./types";

const STORAGE_KEY = "specthread.conversations";

const STORE_VERSION = 2;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function loadStore(): ConversationStore {
  const empty: ConversationStore = { version: STORE_VERSION, conversations: [], specs: [] };
  if (!isBrowser()) return empty;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<ConversationStore>;
    if (!Array.isArray(parsed?.conversations)) return empty;
    const conversations = parsed.conversations.filter(isValidConversation);

    if (parsed.version === STORE_VERSION) {
      const specs = Array.isArray(parsed.specs) ? parsed.specs.filter(isValidSpec) : [];
      return { version: STORE_VERSION, conversations, specs };
    }

    if (parsed.version === 1) return migrateV1(conversations);
    return empty;
  } catch {
    return empty;
  }
}

function migrateV1(conversations: StoredConversation[]): ConversationStore {
  const specs = new Map<string, SpecEntry>();
  for (const c of conversations) {
    if (specs.has(c.specKey) || !c.specKey.startsWith("url:")) continue;
    specs.set(c.specKey, {
      key: c.specKey,
      input: c.specKey.slice("url:".length),
      label: c.label,
      updatedAt: c.updatedAt
    });
  }
  return { version: STORE_VERSION, conversations, specs: [...specs.values()] };
}

export function writeStore(conversations: StoredConversation[], specs: SpecEntry[]): boolean {
  if (!isBrowser()) return false;
  try {
    const store: ConversationStore = { version: STORE_VERSION, conversations, specs };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function clearConversations(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

function isValidConversation(value: unknown): value is StoredConversation {
  const c = value as StoredConversation | null;
  return (
    !!c &&
    typeof c.id === "string" &&
    typeof c.specKey === "string" &&
    Array.isArray(c.messages) &&
    typeof c.updatedAt === "number"
  );
}

function isValidSpec(value: unknown): value is SpecEntry {
  const s = value as SpecEntry | null;
  return (
    !!s && typeof s.key === "string" && typeof s.input === "string" && typeof s.label === "string"
  );
}

export function sanitizeForPersist(conversation: StoredConversation): StoredConversation {
  return { ...conversation, messages: conversation.messages.map(sanitizeMessage) };
}

function sanitizeMessage(message: ChatMessage): ChatMessage {
  const next: ChatMessage = message.streaming ? { ...message, streaming: false } : message;
  if (!next.parts) return next;
  let changed = next !== message;
  const parts = next.parts.map((part) => {
    const stripped = sanitizePart(part);
    if (stripped !== part) changed = true;
    return stripped;
  });
  return changed ? { ...next, parts } : next;
}

function sanitizePart(part: AssistantPart): AssistantPart {
  if (part.type !== "request" || !part.result?.media || !part.result.media.dataUrl) return part;
  return {
    ...part,
    result: {
      ...part.result,
      media: { ...part.result.media, dataUrl: "", truncated: true }
    }
  };
}
