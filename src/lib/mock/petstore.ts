/**
 * Mock spec ingestion — stands in for `app/api/ingest` + `lib/spec` until the
 * backend pass. `loadSpec` simulates dereferencing + flattening, including the
 * two failure guards the brief requires: unparseable input and zero endpoints.
 */

import type { Endpoint, SchemaInfo, ServerInfo, SpecSummary, TagInfo } from "../types";

/** A Petstore-style set of endpoints across three tags. */
const PETSTORE_ENDPOINTS: Endpoint[] = [
  {
    id: "GET:/pets",
    method: "GET",
    path: "/pets",
    tag: "Pets",
    summary: "List all pets",
    parameters: [
      {
        name: "limit",
        location: "query",
        required: false,
        type: "integer",
        description: "Max items to return."
      },
      {
        name: "status",
        location: "query",
        required: false,
        type: "string",
        description: "Filter by status (available, pending, sold)."
      }
    ]
  },
  {
    id: "POST:/pets",
    method: "POST",
    path: "/pets",
    tag: "Pets",
    summary: "Create a pet",
    parameters: [],
    exampleBody: {
      name: "Rex",
      species: "dog",
      status: "available",
      tags: ["good-boy"]
    }
  },
  {
    id: "GET:/pets/{petId}",
    method: "GET",
    path: "/pets/{petId}",
    tag: "Pets",
    summary: "Get a pet by id",
    parameters: [
      {
        name: "petId",
        location: "path",
        required: true,
        type: "integer",
        description: "Id of the pet to fetch."
      }
    ]
  },
  {
    id: "PUT:/pets/{petId}",
    method: "PUT",
    path: "/pets/{petId}",
    tag: "Pets",
    summary: "Replace a pet",
    parameters: [
      {
        name: "petId",
        location: "path",
        required: true,
        type: "integer"
      }
    ],
    exampleBody: {
      name: "Rex",
      species: "dog",
      status: "sold",
      tags: ["good-boy", "adopted"]
    }
  },
  {
    id: "DELETE:/pets/{petId}",
    method: "DELETE",
    path: "/pets/{petId}",
    tag: "Pets",
    summary: "Delete a pet",
    parameters: [
      {
        name: "petId",
        location: "path",
        required: true,
        type: "integer"
      }
    ]
  },
  {
    id: "GET:/store/inventory",
    method: "GET",
    path: "/store/inventory",
    tag: "Store",
    summary: "Returns pet inventories by status",
    parameters: []
  },
  {
    id: "POST:/store/orders",
    method: "POST",
    path: "/store/orders",
    tag: "Store",
    summary: "Place an order for a pet",
    parameters: [],
    exampleBody: {
      petId: 7,
      quantity: 1,
      shipDate: "2026-08-01T10:00:00Z",
      status: "placed"
    }
  },
  {
    id: "GET:/store/orders/{orderId}",
    method: "GET",
    path: "/store/orders/{orderId}",
    tag: "Store",
    summary: "Find purchase order by id",
    parameters: [
      {
        name: "orderId",
        location: "path",
        required: true,
        type: "integer"
      }
    ]
  },
  {
    id: "POST:/users",
    method: "POST",
    path: "/users",
    tag: "Users",
    summary: "Create a user",
    parameters: [],
    exampleBody: {
      username: "ada",
      email: "ada@example.com",
      fullName: "Ada Lovelace"
    }
  },
  {
    id: "GET:/users/{username}",
    method: "GET",
    path: "/users/{username}",
    tag: "Users",
    summary: "Get user by username",
    parameters: [
      {
        name: "username",
        location: "path",
        required: true,
        type: "string"
      }
    ]
  }
];

/** Declared servers — the user can pick one or override the base URL. */
const PETSTORE_SERVERS: ServerInfo[] = [
  { url: "https://petstore3.swagger.io/api/v3", description: "Production" },
  { url: "https://staging.petstore3.swagger.io/api/v3", description: "Staging" },
  { url: "http://localhost:8080/api/v3", description: "Local development" }
];

/** Tag descriptions, shown inline above each group in the endpoint list. */
const PETSTORE_TAGS: TagInfo[] = [
  {
    name: "Pets",
    description: "Everything about the pets in the store — create, list, update and remove."
  },
  { name: "Store", description: "Access to Petstore orders and live inventory counts." },
  { name: "Users", description: "Register and look up store users." }
];

/** Named objects defined in `components.schemas`, surfaced in the details panel. */
const PETSTORE_SCHEMAS: SchemaInfo[] = [
  {
    name: "Pet",
    description: "A pet available in the store.",
    example: { id: 7, name: "Rex", species: "dog", status: "available", tags: ["good-boy"] }
  },
  {
    name: "Order",
    description: "A purchase order for one or more pets.",
    example: { id: 3, petId: 7, quantity: 1, shipDate: "2026-08-01T10:00:00Z", status: "placed" }
  },
  {
    name: "User",
    description: "A registered store user.",
    example: { id: 42, username: "ada", email: "ada@example.com", fullName: "Ada Lovelace" }
  }
];

/** Convenience: the sample input the SpecLoader offers via its "sample" button. */
export const SAMPLE_SPEC_INPUT = "https://petstore3.swagger.io/api/v3/openapi.json";

/** Marker input that lets you exercise the zero-endpoints guard in the mock. */
const EMPTY_SPEC_MARKER = "empty";

export class SpecLoadError extends Error {}

/**
 * Simulate loading + flattening a spec.
 *
 * - blank input → parse error
 * - input containing "empty" → zero-endpoints error
 * - anything else → the Petstore endpoints (after a short, realistic delay)
 */
export async function loadSpec(input: string): Promise<SpecSummary> {
  const trimmed = input.trim();
  await delay(600);

  if (trimmed.length === 0) {
    throw new SpecLoadError("Enter a spec URL or paste the spec text.");
  }

  if (trimmed.toLowerCase().includes(EMPTY_SPEC_MARKER)) {
    throw new SpecLoadError("That spec parsed but contains zero endpoints — nothing to load.");
  }

  // A crude "does this look like a spec?" guard, standing in for a real parse
  // failure. URLs and JSON/YAML-ish text pass; random prose does not.
  const looksLikeSpec =
    /^https?:\/\//i.test(trimmed) ||
    trimmed.includes("openapi") ||
    trimmed.includes("swagger") ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("paths:");

  if (!looksLikeSpec) {
    throw new SpecLoadError("Couldn't parse that as an OpenAPI spec. Paste a URL, JSON, or YAML.");
  }

  return {
    title: "Swagger Petstore",
    version: "1.0.11",
    openapiVersion: "3.0.4",
    description:
      "A sample Pet Store server based on the OpenAPI 3.0 specification. It exposes pets, store orders, and users — enough surface to exercise every kind of request Specthread can propose.",
    contact: { name: "Swagger API Team", email: "apiteam@swagger.io", url: "https://swagger.io" },
    license: { name: "Apache 2.0", url: "https://www.apache.org/licenses/LICENSE-2.0.html" },
    termsOfService: "https://swagger.io/terms/",
    servers: PETSTORE_SERVERS,
    tags: PETSTORE_TAGS,
    schemas: PETSTORE_SCHEMAS,
    endpoints: PETSTORE_ENDPOINTS
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
