"use client";

import { ChevronRight, Loader2, Search } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { CodeBlock } from "@/components/ui/code-block";
import { filterAndGroupEndpoints } from "@/lib/endpoint";
import { useSettings } from "@/lib/settings/context";
import {
  type Endpoint,
  HTTP_METHODS,
  type HttpMethod,
  type SchemaInfo,
  type TagInfo
} from "@/lib/types";
import { EndpointItem } from "./endpoint-item";
import { MethodChip, SchemaChip } from "./method-chip";

/** A request to reveal a specific endpoint/schema row; `nonce` re-triggers repeats. */
export interface SidebarFocus {
  kind: "endpoint" | "schema";
  /** The row's focus key: an endpoint id, or a schema name. */
  key: string;
  nonce: number;
}

interface EndpointListProps {
  endpoints: Endpoint[];
  tags: TagInfo[];
  schemas: SchemaInfo[];
  selectedId: string | null;
  collapsedTags: string[];
  onSelect: (endpoint: Endpoint) => void;
  onSelectSchema: (schema: SchemaInfo) => void;
  onToggleTag: (tag: string) => void;
  /** When set, switch to the right tab and scroll/flash the referenced row. */
  focus?: SidebarFocus | null;
  /** A spec is currently loading (show a spinner instead of the empty state). */
  loading?: boolean;
}

type Tab = "endpoints" | "schemas";

/**
 * Memoized so it stays static while the user types in the chat composer or a
 * reply streams — its props only change on spec/selection/collapse actions.
 */
export const EndpointList = memo(function EndpointList({
  endpoints,
  tags,
  schemas,
  selectedId,
  collapsedTags,
  onSelect,
  onSelectSchema,
  onToggleTag,
  focus,
  loading
}: EndpointListProps) {
  const { settings } = useSettings();
  const [tab, setTab] = useState<Tab>("endpoints");
  const [filter, setFilter] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  // The row key currently flashing after a reference click (cleared on a timer).
  const [flashKey, setFlashKey] = useState<string | null>(null);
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
    () => filterAndGroupEndpoints(endpoints, filter, activeMethods),
    [endpoints, filter, activeMethods]
  );
  const shown = groups.reduce((n, g) => n + g.endpoints.length, 0);

  const showSchemaUsage = settings.endpoints.showSchemaUsage;
  // Stable lookup so the endpoint rows can resolve a used schema name to its info.
  const schemaByName = useMemo(() => new Map(schemas.map((s) => [s.name, s])), [schemas]);
  // Reverse index: which endpoints reference each schema (only built when shown).
  const schemaUsage = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!showSchemaUsage) return map;
    for (const ep of endpoints) {
      for (const name of ep.schemas ?? []) {
        const list = map.get(name);
        if (list) list.push(`${ep.method} ${ep.path}`);
        else map.set(name, [`${ep.method} ${ep.path}`]);
      }
    }
    return map;
  }, [endpoints, showSchemaUsage]);

  // Reveal a clicked reference: switch to its tab, then scroll it into view and
  // flash it. Polls a few frames so a just-switched tab / expanded group has time
  // to mount the row before we look for it.
  useEffect(() => {
    if (!focus) return;
    setTab(focus.kind === "schema" ? "schemas" : "endpoints");
    setFlashKey(focus.key);
    let frame = 0;
    let raf = 0;
    const reveal = () => {
      const el = rootRef.current?.querySelector<HTMLElement>(
        `[data-focus-key="${CSS.escape(focus.key)}"]`
      );
      if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      else if (frame++ < 8) raf = requestAnimationFrame(reveal);
    };
    raf = requestAnimationFrame(reveal);
    const clear = setTimeout(() => setFlashKey(null), 1800);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(clear);
    };
  }, [focus]);

  function toggleMethod(method: HttpMethod) {
    setActiveMethods((prev) =>
      prev.includes(method) ? prev.filter((m) => m !== method) : [...prev, method]
    );
  }

  if (endpoints.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin text-stone-400" />
            <p className="text-xs text-stone-600">Loading the spec…</p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium text-stone-600">No spec loaded</p>
            <p className="text-xs text-stone-600">
              Load an OpenAPI spec above to browse its endpoints.
            </p>
          </>
        )}
      </div>
    );
  }

  const hasSchemas = schemas.length > 0;
  const active = hasSchemas ? tab : "endpoints";

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col">
      {hasSchemas && (
        <div className="flex items-center gap-1 border-b border-line/70 px-3 pt-2">
          <TabButton
            label="Endpoints"
            count={endpoints.length}
            active={active === "endpoints"}
            onClick={() => setTab("endpoints")}
          />
          <TabButton
            label="Schemas"
            count={schemas.length}
            active={active === "schemas"}
            onClick={() => setTab("schemas")}
          />
        </div>
      )}

      {active === "schemas" ? (
        <SchemasView
          schemas={schemas}
          onSelect={onSelectSchema}
          usage={showSchemaUsage ? schemaUsage : undefined}
          flashKey={flashKey}
        />
      ) : (
        <>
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
                className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-sm outline-none placeholder:text-stone-600 focus:border-accent/70 focus:ring-1 focus:ring-accent/20"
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
                        <MethodChip method={method} className="h-5 min-w-16" />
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
                              flash={flashKey === endpoint.id}
                              onSelect={onSelect}
                              showSchemaUsage={showSchemaUsage}
                              schemaByName={schemaByName}
                              onSelectSchema={onSelectSchema}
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
                      flash={flashKey === endpoint.id}
                      onSelect={onSelect}
                      showSchemaUsage={showSchemaUsage}
                      schemaByName={schemaByName}
                      onSelectSchema={onSelectSchema}
                    />
                  ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
});

/** One tab in the sidebar header, with its item count. */
function TabButton({
  label,
  count,
  active,
  onClick
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px flex items-center gap-1.5 border-b-2 px-2.5 py-2 text-xs font-medium transition-colors ${
        active
          ? "border-accent text-stone-800"
          : "border-transparent text-stone-500 hover:text-stone-700"
      }`}
    >
      {label}
      <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] tabular-nums text-stone-500 ring-1 ring-line/70">
        {count}
      </span>
    </button>
  );
}

/** Browsable list of the spec's named schemas — mirrors the endpoint list. */
function SchemasView({
  schemas,
  onSelect,
  usage,
  flashKey
}: {
  schemas: SchemaInfo[];
  onSelect: (schema: SchemaInfo) => void;
  /** Reverse map of schema name → endpoints using it; undefined = feature off. */
  usage?: Map<string, string[]>;
  /** The schema name currently flashing after a reference click, if any. */
  flashKey?: string | null;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return schemas;
    return schemas.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.description?.toLowerCase().includes(q) ?? false)
    );
  }, [schemas, query]);

  return (
    <>
      <div className="border-b border-line/70 px-5 py-4">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-600"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search schemas"
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-3 text-sm outline-none placeholder:text-stone-600 focus:border-accent/70 focus:ring-1 focus:ring-accent/20"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {filtered.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-stone-600">
            No schemas match your search.
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {filtered.map((schema) => (
              <SchemaItem
                key={schema.name}
                schema={schema}
                onSelect={onSelect}
                usedBy={usage?.get(schema.name) ?? (usage ? [] : undefined)}
                flash={flashKey === schema.name}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

/**
 * A schema row styled like an endpoint row: click the row to drop a `#Schema`
 * reference into the composer; the chevron reveals its example shape inline.
 */
function SchemaItem({
  schema,
  onSelect,
  usedBy,
  flash
}: {
  schema: SchemaInfo;
  onSelect: (schema: SchemaInfo) => void;
  /** Endpoints referencing this schema; undefined = usage feature off. */
  usedBy?: string[];
  /** Briefly highlight this row after a reference click. */
  flash?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col" data-focus-key={schema.name}>
      <div
        className={`group flex items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors ${
          flash ? "bg-accent-soft ring-2 ring-accent/60" : "hover:bg-surface"
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(schema)}
          title={schema.description ?? schema.name}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <SchemaChip className="h-5 min-w-16" />
          <span className="truncate font-mono text-xs text-stone-500 transition-colors group-hover:text-stone-800">
            {schema.name}
          </span>
        </button>
        {usedBy !== undefined && (
          <span
            title={
              usedBy.length > 0
                ? `Used by:\n${usedBy.join("\n")}`
                : "Not referenced by any endpoint"
            }
            className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10px] tabular-nums text-stone-500 ring-1 ring-line/70"
          >
            {usedBy.length === 1 ? "1 endpoint" : `${usedBy.length} endpoints`}
          </span>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title={open ? "Hide shape" : "Show shape"}
          aria-label={open ? "Hide shape" : "Show shape"}
          className="shrink-0 rounded p-1 text-stone-400 hover:bg-surface-sunken hover:text-stone-600"
        >
          <ChevronRight size={14} className={`transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
      </div>
      {open && (
        <CodeBlock
          code={JSON.stringify(schema.example, null, 2)}
          className="mb-1 ml-[13px] mt-1 rounded-md border border-line"
        />
      )}
    </div>
  );
}
