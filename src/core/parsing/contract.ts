import type { SpecSummary } from "@/lib/types";

export class SpecLoadError extends Error {}

export interface SpecParser {
  parseSpec(input: string): Promise<SpecSummary>;
}
