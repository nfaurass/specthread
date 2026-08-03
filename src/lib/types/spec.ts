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
  /**
   * Names of the named component schemas this operation references (transitively)
   * across its request body, parameters, and responses — sorted, de-duplicated.
   * Powers the optional schema↔endpoint cross-reference in the sidebar.
   */
  schemas?: string[];
  /**
   * Effective security as an OR-list of AND-lists of scheme keys (the spec's
   * `security`, per-operation override falling back to the global one). Empty =
   * no auth required; each inner array is a set of schemes that must all apply.
   */
  security?: string[][];
}

/** The kind of a declared security scheme (OpenAPI 3.x / Swagger 2.0). */
export type SecuritySchemeType = "apiKey" | "http" | "oauth2" | "openIdConnect";

/** One entry from `components.securitySchemes` (or Swagger 2.0 `securityDefinitions`). */
export interface SecurityScheme {
  /** The name it's declared under — how `security` requirements reference it. */
  key: string;
  type: SecuritySchemeType;
  description?: string;
  /** apiKey: where the key travels. */
  in?: "header" | "query" | "cookie";
  /** apiKey: the header/query/cookie name the key is sent as. */
  paramName?: string;
  /** http: the scheme, e.g. `bearer` or `basic`. */
  scheme?: string;
  /** http bearer: an optional hint like `JWT`. */
  bearerFormat?: string;
}

/** A user-entered credential for one scheme (value for keys/tokens, or basic pair). */
export interface SchemeCredential {
  value?: string;
  username?: string;
  password?: string;
}

/** Per-scheme credentials, keyed by the scheme's `key`. */
export type Credentials = Record<string, SchemeCredential>;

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
  /** Declared security schemes, referenced by each endpoint's `security`. */
  securitySchemes: SecurityScheme[];
  endpoints: Endpoint[];
}

/**
 * Everything the UI needs about the loaded spec (drives the locked spec bar).
 * Same shape as a `SpecSummary` minus the endpoint list, plus the rolled-up
 * counts the bar displays.
 */
export interface SpecMeta extends Omit<SpecSummary, "endpoints"> {
  endpointCount: number;
  tagCount: number;
}
