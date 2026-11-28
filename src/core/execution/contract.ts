import type { ExecuteResult, ProposedRequest } from "@/lib/types";
import type { ExecutionPolicy } from "../context";

export interface Executor {
  execute(request: ProposedRequest, policy: ExecutionPolicy): Promise<ExecuteResult>;
}
