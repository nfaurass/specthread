import type { ExecuteResult, ProposedRequest } from "@/lib/types";
import type { ExecutionPolicy } from "../context";

/** Executes a confirmed request under the given guards. */
export interface Executor {
  execute(request: ProposedRequest, policy: ExecutionPolicy): Promise<ExecuteResult>;
}
