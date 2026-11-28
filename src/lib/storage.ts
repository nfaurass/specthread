import type { Provider } from "./types";

interface Preferences {
  provider: Provider;

  collapsedTags: string[];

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
  } catch {}
}

export type { Preferences };
