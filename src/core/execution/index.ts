import type { Executor } from "./contract";
import { httpExecutor } from "./http";

export type { Executor } from "./contract";

/** Active executor: browser-first with an `/api/execute` proxy fallback. */
export const executor: Executor = httpExecutor;
