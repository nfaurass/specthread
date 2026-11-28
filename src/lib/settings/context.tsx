"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { DEFAULT_SETTINGS, type Settings } from "./types";

const STORAGE_KEY = "specthread.settings";

interface SettingsContextValue {
  settings: Settings;

  hydrated: boolean;

  patch: (partial: Partial<Settings>) => void;

  importSettings: (raw: unknown) => boolean;
  reset: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function mergeSettings(base: Settings, saved: Partial<Settings>): Settings {
  return {
    ...base,
    ...saved,
    generation: { ...base.generation, ...(saved.generation ?? {}) },
    chat: { ...base.chat, ...(saved.chat ?? {}) },
    conversations: { ...base.conversations, ...(saved.conversations ?? {}) },
    metrics: { ...base.metrics, ...(saved.metrics ?? {}) },
    endpoints: { ...base.endpoints, ...(saved.endpoints ?? {}) },
    requests: { ...base.requests, ...(saved.requests ?? {}) },

    providers: Array.isArray(saved.providers) ? saved.providers : base.providers,
    models: Array.isArray(saved.models) ? saved.models : base.models
  };
}

function loadSettings(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return mergeSettings(DEFAULT_SETTINGS, JSON.parse(raw) as Partial<Settings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setSettings(loadSettings());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }, [settings, hydrated]);

  const patch = useCallback((partial: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const importSettings = useCallback((raw: unknown): boolean => {
    if (typeof raw !== "object" || raw === null) return false;
    setSettings(mergeSettings(DEFAULT_SETTINGS, raw as Partial<Settings>));
    return true;
  }, []);

  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const value = useMemo(
    () => ({ settings, hydrated, patch, importSettings, reset }),
    [settings, hydrated, patch, importSettings, reset]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used within a SettingsProvider");
  return ctx;
}
