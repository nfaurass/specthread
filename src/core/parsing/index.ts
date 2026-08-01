import type { SpecMeta, SpecSummary } from "@/lib/types";
import { SpecLoadError, type SpecParser } from "./contract";
import { fetchSpecText } from "./fetch";
import { parseSpecDocument } from "./openapi";

export type { SpecParser } from "./contract";
export { SpecLoadError } from "./contract";

/** Active parser: fetch (browser-first) + parse, entirely client-side. */
export const specParser: SpecParser = {
  async parseSpec(input) {
    const trimmed = input.trim();
    if (!trimmed) throw new SpecLoadError("Enter a spec URL or paste the spec text.");
    // Keep the source URL so the parser can absolutize relative server URLs.
    const isUrl = /^https?:\/\//i.test(trimmed);
    const text = isUrl ? await fetchSpecText(trimmed) : trimmed;
    return parseSpecDocument(text, isUrl ? trimmed : undefined);
  }
};

/** Derive the locked-bar metadata (counts + spec info) from a loaded summary. */
export function toSpecMeta(summary: SpecSummary): SpecMeta {
  const { endpoints, ...rest } = summary;
  return {
    ...rest,
    endpointCount: endpoints.length,
    tagCount: new Set(endpoints.map((e) => e.tag)).size
  };
}
