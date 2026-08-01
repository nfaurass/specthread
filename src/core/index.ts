/**
 * The core capability layer. The frontend imports only from here; each
 * capability owns one concern (parse / retrieve / chat / build request /
 * execute) behind a stable contract, so swapping a mock for a real backend is
 * a one-line change inside that capability's `index.ts`.
 */
export * from "./chat";
export * from "./context";
export * from "./execution";
export * from "./parsing";
export * from "./request";
export * from "./retrieval";
