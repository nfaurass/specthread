import type { ChatMessage } from "@/lib/types";

/** A saved conversation, tied to the spec it was held against. */
export interface StoredConversation {
  id: string;
  /** Stable identity of the spec (see `computeSpecKey`) this belongs to. */
  specKey: string;
  /** Human label for the spec, shown in the switcher (e.g. the spec title). */
  label: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

/** A loaded spec remembered so its conversations can be reopened from the home page. */
export interface SpecEntry {
  key: string;
  /** The URL or spec text needed to reload this spec. */
  input: string;
  label: string;
  updatedAt: number;
}

/** The whole persisted store. Versioned so a format change can be discarded safely. */
export interface ConversationStore {
  version: number;
  conversations: StoredConversation[];
  /** Known specs, so a saved conversation can reload its spec on open. */
  specs: SpecEntry[];
}
