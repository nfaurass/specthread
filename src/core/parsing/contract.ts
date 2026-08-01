import type { SpecSummary } from "@/lib/types";

/** Thrown when input can't be parsed or yields no endpoints. */
export class SpecLoadError extends Error {}

/** Loads + flattens an OpenAPI document into a dereferenced summary. */
export interface SpecParser {
  parseSpec(input: string): Promise<SpecSummary>;
}
