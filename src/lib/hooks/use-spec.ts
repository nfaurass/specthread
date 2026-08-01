import { useCallback, useEffect, useState } from "react";
import { loadSpec, SpecLoadError } from "@/lib/mock/petstore";
import { loadPreferences, savePreferences } from "@/lib/storage";
import type { Endpoint, SpecMeta } from "@/lib/types";

/** Owns spec ingestion, the endpoint list, selection, and collapsed tag groups. */
export function useSpec() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [meta, setMeta] = useState<SpecMeta | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsedTags, setCollapsedTags] = useState<string[]>([]);
  /** Active base URL — a spec server or a user override. Empty until a spec loads. */
  const [baseUrl, setBaseUrl] = useState("");

  useEffect(() => {
    const prefs = loadPreferences();
    setCollapsedTags(prefs.collapsedTags);
    setInput(prefs.lastSpecInput);
  }, []);

  const load = useCallback(async (value: string) => {
    setLoading(true);
    setError(null);
    try {
      const summary = await loadSpec(value);
      setEndpoints(summary.endpoints);
      setMeta({
        title: summary.title,
        version: summary.version,
        openapiVersion: summary.openapiVersion,
        description: summary.description,
        contact: summary.contact,
        license: summary.license,
        termsOfService: summary.termsOfService,
        servers: summary.servers,
        tags: summary.tags,
        schemas: summary.schemas,
        endpointCount: summary.endpoints.length,
        tagCount: new Set(summary.endpoints.map((e) => e.tag)).size
      });
      setBaseUrl(summary.servers[0]?.url ?? "");
      setSelectedId(null);
      savePreferences({ lastSpecInput: value });
    } catch (err) {
      setError(
        err instanceof SpecLoadError ? err.message : "Something went wrong loading that spec."
      );
      setEndpoints([]);
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleTag = useCallback((tag: string) => {
    setCollapsedTags((prev) => {
      const next = prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag];
      savePreferences({ collapsedTags: next });
      return next;
    });
  }, []);

  return {
    endpoints,
    meta,
    input,
    setInput,
    loading,
    error,
    selectedId,
    setSelectedId,
    collapsedTags,
    toggleTag,
    baseUrl,
    setBaseUrl,
    load,
    hasSpec: endpoints.length > 0
  };
}
