import type { StoredConversation } from "./types";

/** A collision-resistant id for a new conversation. */
function newConversationId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A fresh, empty conversation for a spec. */
export function makeConversation(specKey: string, label: string): StoredConversation {
  const now = Date.now();
  return { id: newConversationId(), specKey, label, messages: [], createdAt: now, updatedAt: now };
}

/**
 * Keep at most `keepPerSpec` non-empty conversations per spec (newest by
 * `updatedAt`). Empty drafts and the protected (active) conversation are always
 * kept so the user never loses what's in front of them. `keepPerSpec` is clamped
 * to at least 1. Pure — returns a filtered list, preserving input order.
 */
export function enforceRetention(
  list: StoredConversation[],
  keepPerSpec: number,
  protectId: string | null
): StoredConversation[] {
  const keep = Math.max(1, Math.floor(keepPerSpec) || 1);
  const bySpec = new Map<string, StoredConversation[]>();
  for (const conversation of list) {
    const arr = bySpec.get(conversation.specKey) ?? [];
    arr.push(conversation);
    bySpec.set(conversation.specKey, arr);
  }

  const survivors = new Set<string>();
  for (const arr of bySpec.values()) {
    const newest = arr
      .filter((c) => c.messages.length > 0)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, keep);
    for (const c of newest) survivors.add(c.id);
    // Never drop an empty draft or the active conversation.
    for (const c of arr) {
      if (c.messages.length === 0 || c.id === protectId) survivors.add(c.id);
    }
  }

  const filtered = list.filter((c) => survivors.has(c.id));
  return filtered.length === list.length ? list : filtered;
}

/** The oldest conversation eligible to be shed under storage pressure, if any. */
export function oldestEvictable(
  list: StoredConversation[],
  protectId: string | null
): StoredConversation | undefined {
  let oldest: StoredConversation | undefined;
  for (const conversation of list) {
    if (conversation.id === protectId) continue;
    if (!oldest || conversation.updatedAt < oldest.updatedAt) oldest = conversation;
  }
  return oldest;
}

/** Relative "time ago", falling back to a date past a week. */
export function relativeTime(ts: number): string {
  const minutes = Math.floor((Date.now() - ts) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

/** A short human title for a conversation — its first user message, or a default. */
export function conversationTitle(conversation: StoredConversation): string {
  const firstUser = conversation.messages.find((m) => m.role === "user");
  const text = firstUser?.text.trim();
  if (!text) return "New conversation";
  const oneLine = text.replace(/\s+/g, " ");
  return oneLine.length > 48 ? `${oneLine.slice(0, 48)}…` : oneLine;
}
