import type { Endpoint, HttpMethod } from "./types";

/** Verb that maps a clicked endpoint to a natural chat intent. */
const SEED_VERB: Record<HttpMethod, string> = {
  GET: "Get",
  POST: "Create",
  PUT: "Update",
  PATCH: "Update",
  DELETE: "Delete",
  HEAD: "Inspect",
  OPTIONS: "Inspect"
};

/** The composer text seeded when an endpoint is selected in the sidebar. */
export function seedPromptForEndpoint(endpoint: Endpoint): string {
  return `${SEED_VERB[endpoint.method]} ${endpoint.path}`;
}
