/**
 * Tiny typed localStorage helpers for **non-secret UI preferences only**.
 *
 * By design this module exposes a fixed, closed set of preference keys — there
 * is intentionally no generic setter, so API keys / auth headers can never be
 * routed through here. Those live in React state (browser memory) only.
 */

import type { Provider } from "./types";

interface Preferences {
  /** Last selected provider (name only — never the key). */
  provider: Provider;
  /** Tag groups the user has collapsed in the endpoint list. */
  collapsedTags: string[];
  /** Last spec input text, for convenience across reloads. */
  lastSpecInput: string;
}

const STORAGE_KEY = "specthread.prefs";

const DEFAULTS: Preferences = {
  provider: "anthropic",
  collapsedTags: [],
  lastSpecInput: ""
};

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function loadPreferences(): Preferences {
  if (!isBrowser()) return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return { ...DEFAULTS, ...parsed };
  } catch {
    return DEFAULTS;
  }
}

export function savePreferences(prefs: Partial<Preferences>): void {
  if (!isBrowser()) return;
  try {
    const next = { ...loadPreferences(), ...prefs };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage full / disabled — prefs are best-effort, never critical. */
  }
}

export type { Preferences };
