import type { ChatEngine } from "./contract";
import { httpChatEngine } from "./http";

export type { ChatEngine, ChatTurnInput, TurnEvent } from "./contract";
export { responseHandle, shapeOf } from "./response-query";
export { type VerifyInput, type VerifyResult, verifyModel } from "./verify";

export const chatEngine: ChatEngine = httpChatEngine;
