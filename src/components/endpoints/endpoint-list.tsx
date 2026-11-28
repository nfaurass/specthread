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

export interface SidebarFocus {
  kind: "endpoint" | "schema";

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

  focus?: SidebarFocus | null;

  loading?: boolean;
}

type Tab = "endpoints" | "schemas";

const SEARCH_INPUT_CLASS =
  "h-9 w-full rounded-xl border border-transparent bg-black/5 pl-9 pr-3 text-[13px] outline-none transition placeholder:text-stone-500 hover:bg-black/7 focus:border-accent/50 focus:bg-surface focus:ring-4 focus:ring-accent/15 dark:bg-white/6 dark:hover:bg-white/9 dark:focus:bg-surface";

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

  const [flashKey, setFlashKey] = useState<string | null>(null);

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

  const schemaByName = useMemo(() => new Map(schemas.map((s) => [s.name, s])), [schemas]);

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
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-6 text-center">
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin text-accent" />
            <p className="animate-shimmer mt-1 text-xs text-stone-500">Loading your spec…</p>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-stone-700">No spec loaded</p>
            <p className="max-w-[16rem] text-xs leading-relaxed text-stone-500">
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
        <div className="px-4 pt-3.5">
          <div className="relative grid grid-cols-2 rounded-full bg-black/5 p-0.5 dark:bg-white/6">
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-surface shadow-sm ring-1 ring-black/5 transition-transform duration-300 ease-apple dark:bg-surface-sunken dark:ring-white/5 ${
                active === "schemas" ? "translate-x-full" : ""
              }`}
            />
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
          <div className="flex flex-col gap-3 px-4 pb-2 pt-3">
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
              />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search endpoints"
                autoComplete="off"
                className={SEARCH_INPUT_CLASS}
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
                        className={`rounded-md transition hover:opacity-80 ${
                          on ? "" : "opacity-35 hover:opacity-75"
                        }`}
                      >
                        <MethodChip method={method} className="h-5 min-w-14" />
                      </button>
                    );
                  })}
                </div>
                {activeMethods.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveMethods([])}
                    className="shrink-0 text-xs font-medium text-accent transition hover:opacity-70"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
            {shown === 0 ? (
              <p className="px-2 py-8 text-center text-sm text-stone-500">No endpoints match.</p>
            ) : settings.endpoints.groupByTag ? (
              <div className="flex flex-col gap-3">
                {groups.map((group) => {
                  const collapsed = collapsedTags.includes(group.tag);
                  const description = tagDescriptions.get(group.tag);
                  return (
                    <section key={group.tag}>
                      <button
                        type="button"
                        onClick={() => onToggleTag(group.tag)}
                        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-black/4 dark:hover:bg-white/6"
                      >
                        <ChevronRight
                          size={13}
                          strokeWidth={2.5}
                          className={`shrink-0 text-stone-400 transition-transform duration-300 ${
                            collapsed ? "" : "rotate-90"
                          }`}
                        />
                        <span className="truncate text-xs font-semibold text-stone-600">
                          {group.tag}
                        </span>
                        <span className="ml-auto text-[11px] font-medium tabular-nums text-stone-400">
                          {group.endpoints.length}
                        </span>
                      </button>
                      {!collapsed && description && (
                        <p className="mb-1 mt-0.5 px-2 text-[11px] leading-relaxed text-stone-500">
                          {description}
                        </p>
                      )}
                      {!collapsed && (
                        <div className="mt-0.5 flex animate-fade-in flex-col gap-px">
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
      className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? "text-stone-900" : "text-stone-600 hover:text-stone-800"
      }`}
    >
      {label}
      <span className="text-[11px] tabular-nums text-stone-400">{count}</span>
    </button>
  );
}

function SchemasView({
  schemas,
  onSelect,
  usage,
  flashKey
}: {
  schemas: SchemaInfo[];
  onSelect: (schema: SchemaInfo) => void;

  usage?: Map<string, string[]>;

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
      <div className="px-4 pb-2 pt-3">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-500"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search schemas"
            autoComplete="off"
            className={SEARCH_INPUT_CLASS}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
        {filtered.length === 0 ? (
          <p className="px-2 py-8 text-center text-sm text-stone-500">No schemas match.</p>
        ) : (
          <div className="flex flex-col gap-px">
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

function SchemaItem({
  schema,
  onSelect,
  usedBy,
  flash
}: {
  schema: SchemaInfo;
  onSelect: (schema: SchemaInfo) => void;

  usedBy?: string[];

  flash?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col" data-focus-key={schema.name}>
      <div
        className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition ${
          flash ? "bg-accent-soft ring-2 ring-accent/50" : "hover:bg-black/4 dark:hover:bg-white/6"
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(schema)}
          title={schema.description ?? schema.name}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <SchemaChip className="h-5 min-w-14" />
          <span className="truncate font-mono text-xs text-stone-600 transition-colors group-hover:text-stone-900">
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
            className="shrink-0 text-[11px] tabular-nums text-stone-400"
          >
            {usedBy.length === 1 ? "1 endpoint" : `${usedBy.length} endpoints`}
          </span>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title={open ? "Hide shape" : "Show shape"}
          aria-label={open ? "Hide shape" : "Show shape"}
          className="shrink-0 rounded-md p-1 text-stone-400 transition hover:bg-black/5 hover:text-stone-700 dark:hover:bg-white/10"
        >
          <ChevronRight
            size={14}
            className={`transition-transform duration-300 ${open ? "rotate-90" : ""}`}
          />
        </button>
      </div>
      {open && (
        <CodeBlock
          code={JSON.stringify(schema.example, null, 2)}
          className="mx-1 mb-1 mt-1 animate-fade-in rounded-xl bg-surface"
        />
      )}
    </div>
  );
}
