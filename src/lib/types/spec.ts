import type { HttpMethod, Parameter } from "./http";

export interface Endpoint {
  id: string;
  method: HttpMethod;
  path: string;

  tag: string;
  summary?: string;
  parameters: Parameter[];

  exampleBody?: unknown;

  schemas?: string[];

  security?: string[][];
}

export type SecuritySchemeType = "apiKey" | "http" | "oauth2" | "openIdConnect";

export interface SecurityScheme {
  key: string;
  type: SecuritySchemeType;
  description?: string;

  in?: "header" | "query" | "cookie";

  paramName?: string;

  scheme?: string;

  bearerFormat?: string;
}

export interface SchemeCredential {
  value?: string;
  username?: string;
  password?: string;
}

export type Credentials = Record<string, SchemeCredential>;

export interface ServerInfo {
  url: string;
  description?: string;
}

export interface TagInfo {
  name: string;
  description?: string;
}

export interface SchemaInfo {
  name: string;
  description?: string;

  example: unknown;
}

export interface SpecContact {
  name?: string;
  url?: string;
  email?: string;
}

export interface SpecLicense {
  name: string;
  url?: string;
}

export interface SpecSummary {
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

  securitySchemes: SecurityScheme[];
  endpoints: Endpoint[];
}

export interface SpecMeta extends Omit<SpecSummary, "endpoints"> {
  endpointCount: number;
  tagCount: number;
}
