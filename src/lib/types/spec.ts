import type { HttpMethod, Parameter } from "./http";

/**
 * A single flattened operation from a dereferenced spec — one row in the left
 * pane. Produced by ingestion (mocked for now).
 */
export interface Endpoint {
  /** Stable id, e.g. `${method}:${path}`. */
  id: string;
  method: HttpMethod;
  path: string;
  /** Category/tag used to group endpoints in the list. */
  tag: string;
  summary?: string;
  parameters: Parameter[];
  /** Example request body, if the operation takes one. */
  exampleBody?: unknown;
}

/** A declared server (base URL) from the spec's `servers` block. */
export interface ServerInfo {
  url: string;
  description?: string;
}

/** A tag with its optional human description, from the spec's `tags` block. */
export interface TagInfo {
  name: string;
  description?: string;
}

/** A named object/schema defined under `components.schemas`. */
export interface SchemaInfo {
  name: string;
  description?: string;
  /** An example instance of the schema, pretty-printable as JSON. */
  example: unknown;
}

/** Contact block from `info.contact`. */
export interface SpecContact {
  name?: string;
  url?: string;
  email?: string;
}

/** License block from `info.license`. */
export interface SpecLicense {
  name: string;
  url?: string;
}

/** The result of loading + flattening a spec. */
export interface SpecSummary {
  /** Human title of the spec, if present. */
  title: string;
  /** API version from `info.version`, e.g. "1.0.11". */
  version?: string;
  /** OpenAPI/Swagger document version, e.g. "3.0.4". */
  openapiVersion?: string;
  /** Long-form description from `info.description`. */
  description?: string;
  contact?: SpecContact;
  license?: SpecLicense;
  termsOfService?: string;
  /** Declared servers; the first is the default base URL. */
  servers: ServerInfo[];
  /** Declared tags with descriptions. */
  tags: TagInfo[];
  /** Named objects defined in the spec. */
  schemas: SchemaInfo[];
  endpoints: Endpoint[];
}

/** Everything the UI needs about the loaded spec (drives the locked spec bar). */
export interface SpecMeta {
  title: string;
  version?: string;
  openapiVersion?: string;
  description?: string;
  contact?: SpecContact;
  license?: SpecLicense;
  termsOfService?: string;
  servers: ServerInfo[];
  tags: TagInfo[];
  schemas: SchemaInfo[];
  endpointCount: number;
  tagCount: number;
}
