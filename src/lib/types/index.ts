/**
 * Barrel for Specthread's domain types. Split by concern (http / spec / chat /
 * provider / metrics) but re-exported here so callers keep importing from
 * `@/lib/types`. These mirror the contract the backend will implement later.
 */
export * from "./chat";
export * from "./http";
export * from "./metrics";
export * from "./provider";
export * from "./spec";
