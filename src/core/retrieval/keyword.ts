import type { RankedEndpoint, Retriever } from "./contract";

/** Crude keyword scoring — the seam a pgvector/embedding retriever replaces. */
export const keywordRetriever: Retriever = {
  retrieve(query, endpoints, opts) {
    const terms = query.toLowerCase().match(/[a-z]+/g) ?? [];
    const ranked: RankedEndpoint[] = endpoints
      .map((endpoint) => {
        const haystack = `${endpoint.path} ${endpoint.tag} ${endpoint.summary ?? ""}`.toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (term.length < 3) continue;
          if (haystack.includes(term)) score += 1;
        }
        return { endpoint, score };
      })
      .sort((a, b) => b.score - a.score);
    return opts?.limit === undefined ? ranked : ranked.slice(0, opts.limit);
  }
};
