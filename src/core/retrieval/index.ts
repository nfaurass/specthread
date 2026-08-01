import type { Retriever } from "./contract";
import { keywordRetriever } from "./keyword";

export type { RankedEndpoint, RetrieveOptions, Retriever } from "./contract";

/** Active retriever. Swap this for an embedding-based one when it lands. */
export const retriever: Retriever = keywordRetriever;
