import type { Executor } from "./contract";
import { httpExecutor } from "./http";

export type { Executor } from "./contract";

export const executor: Executor = httpExecutor;
