import type { Endpoint } from "@/lib/types";

/** An endpoint paired with its relevance score for a query. */
export interface RankedEndpoint {
  endpoint: Endpoint;
  score: number;
}

export interface RetrieveOptions {
  /** Cap the number of results; omit to return all endpoints, ranked. */
  limit?: number;
}

/** Ranks endpoints by relevance to a natural-language query. */
export interface Retriever {
  retrieve(query: string, endpoints: Endpoint[], opts?: RetrieveOptions): RankedEndpoint[];
}
