"use client";

import { ChevronRight, Search } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { useSettings } from "@/lib/settings/context";
import { type Endpoint, HTTP_METHODS, type HttpMethod, type TagInfo } from "@/lib/types";
import { EndpointItem } from "./endpoint-item";
import { MethodChip } from "./method-chip";

interface EndpointListProps {
  endpoints: Endpoint[];
  tags: TagInfo[];
  selectedId: string | null;
  collapsedTags: string[];
  onSelect: (endpoint: Endpoint) => void;
  onToggleTag: (tag: string) => void;
}

/**
 * Memoized so it stays static while the user types in the chat composer or a
 * reply streams — its props only change on spec/selection/collapse actions.
 */
export const EndpointList = memo(function EndpointList({
  endpoints,
  tags,
  selectedId,
  collapsedTags,
  onSelect,
  onToggleTag
}: EndpointListProps) {
  const { settings } = useSettings();
  const [filter, setFilter] = useState("");
  // Empty = no method filter (show all).
  const [activeMethods, setActiveMethods] = useState<HttpMethod[]>([]);

  const availableMethods = useMemo(
    () => HTTP_METHODS.filter((m) => endpoints.some((e) => e.method === m)),
    [endpoints]
  );

  const tagDescriptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of tags) if (t.description) map.set(t.name, t.description);
    return map;
  }, [tags]);

  const groups = useMemo(
    () => groupByTag(endpoints, filter, activeMethods),
    [endpoints, filter, activeMethods]
  );
  const total = endpoints.length;
  const shown = groups.reduce((n, g) => n + g.endpoints.length, 0);

  function toggleMethod(method: HttpMethod) {
    setActiveMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  }

  if (total === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 text-center">
        <p className="text-sm font-medium text-stone-600">No spec loaded</p>
        <p className="text-xs text-stone-600">
          Load an OpenAPI spec above to browse its endpoints.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Filter controls */}
      <div className="flex flex-col gap-2 border-b border-line/70 px-5 py-4">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-600"
          />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search endpoints"
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-sm outline-none placeholder:text-stone-600 focus:border-stone-400 focus:ring-1 focus:ring-stone-300"
          />
        </div>

        {settings.endpoints.showMethodFilter && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {availableMethods.map((method) => {
                const on = activeMethods.length === 0 || activeMethods.includes(method);
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => toggleMethod(method)}
                    aria-pressed={activeMethods.includes(method)}
                    className={`rounded transition-opacity hover:opacity-80 ${
                      on ? "" : "opacity-40 hover:opacity-75"
                    }`}
                  >
                    <MethodChip method={method} className="w-16" />
                  </button>
                );
              })}
            </div>
            {activeMethods.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveMethods([])}
                className="shrink-0 text-xs text-stone-600 hover:text-stone-700"
              >
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* Grouped endpoints */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {shown === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-stone-600">
            No endpoints match your filters.
          </p>
        ) : settings.endpoints.groupByTag ? (
          <div className="flex flex-col gap-4">
            {groups.map((group) => {
              const collapsed = collapsedTags.includes(group.tag);
              const description = tagDescriptions.get(group.tag);
              return (
                <section key={group.tag}>
                  <button
                    type="button"
                    onClick={() => onToggleTag(group.tag)}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-surface"
                  >
                    <ChevronRight
                      size={14}
                      className={`shrink-0 text-stone-400 transition-transform ${
                        collapsed ? "" : "rotate-90"
                      }`}
                    />
                    <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                      {group.tag}
                    </span>
                    <span className="ml-auto rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium tabular-nums text-stone-500 ring-1 ring-line/70">
                      {group.endpoints.length}
                    </span>
                  </button>
                  {!collapsed && description && (
                    <p className="ml-[28px] mb-1 mt-0.5 pr-2 text-[11px] leading-relaxed text-stone-400">
                      {description}
                    </p>
                  )}
                  {!collapsed && (
                    <div className="ml-[13px] mt-1 flex flex-col gap-0.5 border-l border-line/60 pl-2">
                      {group.endpoints.map((endpoint) => (
                        <EndpointItem
                          key={endpoint.id}
                          endpoint={endpoint}
                          selected={endpoint.id === selectedId}
                          onSelect={onSelect}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {groups
              .flatMap((g) => g.endpoints)
              .map((endpoint) => (
                <EndpointItem
                  key={endpoint.id}
                  endpoint={endpoint}
                  selected={endpoint.id === selectedId}
                  onSelect={onSelect}
                />
              ))}
          </div>
        )}
      </div>
    </div>
  );
});

interface TagGroup {
  tag: string;
  endpoints: Endpoint[];
}

function groupByTag(endpoints: Endpoint[], filter: string, methods: HttpMethod[]): TagGroup[] {
  const needle = filter.trim().toLowerCase();
  const matched = endpoints.filter((e) => {
    if (methods.length > 0 && !methods.includes(e.method)) return false;
    if (!needle) return true;
    return (
      e.path.toLowerCase().includes(needle) ||
      e.method.toLowerCase().includes(needle) ||
      e.tag.toLowerCase().includes(needle) ||
      (e.summary?.toLowerCase().includes(needle) ?? false)
    );
  });

  const byTag = new Map<string, Endpoint[]>();
  for (const endpoint of matched) {
    const list = byTag.get(endpoint.tag) ?? [];
    list.push(endpoint);
    byTag.set(endpoint.tag, list);
  }

  return [...byTag.entries()].map(([tag, list]) => ({ tag, endpoints: list }));
}
