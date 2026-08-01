import type { ChatEngine } from "./contract";
import { mockChatEngine } from "./mock";

export type { ChatEngine, ChatTurnInput, TurnEvent } from "./contract";

/** Active chat engine. Swap this for the real `/api/chat` SSE client. */
export const chatEngine: ChatEngine = mockChatEngine;
