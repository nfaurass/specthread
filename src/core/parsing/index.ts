import type { SpecMeta, SpecSummary } from "@/lib/types";
import { SpecLoadError, type SpecParser } from "./contract";
import { fetchSpecText } from "./fetch";
import { parseSpecDocument } from "./openapi";

export type { SpecParser } from "./contract";
export { SpecLoadError } from "./contract";

/** Resolve raw spec text: fetch it when input is a URL, else use it verbatim. */
async function resolveSpecText(input: string): Promise<string> {
  const trimmed = input.trim();
  if (!trimmed) throw new SpecLoadError("Enter a spec URL or paste the spec text.");
  return /^https?:\/\//i.test(trimmed) ? fetchSpecText(trimmed) : trimmed;
}

/** Active parser: fetch (browser-first) + parse, entirely client-side. */
export const specParser: SpecParser = {
  async parseSpec(input) {
    return parseSpecDocument(await resolveSpecText(input));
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
