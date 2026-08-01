/**
 * A provider id. Built-ins ("anthropic", "openai", "google") and any custom
 * provider the user adds are all just strings — providers are configured as a
 * list in settings, not a fixed enum.
 */
export type Provider = string;
