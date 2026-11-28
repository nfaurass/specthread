import type { ChatMessage } from "@/lib/types";

export interface StoredConversation {
  id: string;

  specKey: string;

  label: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface SpecEntry {
  key: string;

  input: string;
  label: string;
  updatedAt: number;
}

export interface ConversationStore {
  version: number;
  conversations: StoredConversation[];

  specs: SpecEntry[];
}
