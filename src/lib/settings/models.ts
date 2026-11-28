import type { ModelOption, Settings } from "./types";

export function usableModels(settings: Settings): ModelOption[] {
  const ready = new Set(
    settings.providers.filter((p) => p.apiKey.trim().length > 0).map((p) => p.id)
  );
  return settings.models.filter((m) => ready.has(m.provider));
}

export function activeModel(settings: Settings): ModelOption | undefined {
  const usable = usableModels(settings);
  return usable.find((m) => m.id === settings.activeModelId) ?? usable[0];
}
