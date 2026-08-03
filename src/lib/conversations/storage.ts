import type { AssistantPart, ChatMessage } from "@/lib/types";
import type { ConversationStore, SpecEntry, StoredConversation } from "./types";

const STORAGE_KEY = "specthread.conversations";
/** Bump when the stored shape changes incompatibly. */
const STORE_VERSION = 2;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

/** Read the store, tolerating absent / corrupt / out-of-version data (→ empty). */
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
    // v1 had no spec registry: keep the conversations and reconstruct spec entries
    // for URL-loaded specs (whose source lives in the key) so they stay openable.
    if (parsed.version === 1) return migrateV1(conversations);
    return empty;
  } catch {
    return empty;
  }
}

/** Rebuild a v2 store from v1 conversations, recovering URL specs from their keys. */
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

/** Write the store. Returns false when it couldn't be saved (quota / disabled). */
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

/** Forget every saved conversation (used by the Settings purge control). */
export function clearConversations(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* best effort */
  }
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

/**
 * Produce a storage-safe copy of a conversation: drop transient streaming flags
 * and strip heavy base64 media bodies (kept only for the live session) down to a
 * lightweight placeholder, so one image/PDF response can't blow the storage quota.
 * Text response bodies are preserved so the model can still inspect them later.
 */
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
