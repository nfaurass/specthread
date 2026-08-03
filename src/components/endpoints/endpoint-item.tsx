import { memo } from "react";
import type { Endpoint, SchemaInfo } from "@/lib/types";
import { MethodChip } from "./method-chip";

interface EndpointItemProps {
  endpoint: Endpoint;
  selected: boolean;
  onSelect: (endpoint: Endpoint) => void;
  /** Briefly highlight this row after a reference click. */
  flash?: boolean;
  /** When set, show chips for the named schemas this endpoint uses. */
  showSchemaUsage?: boolean;
  /** Resolves a schema name to its info, for the usage chips (stable ref). */
  schemaByName?: Map<string, SchemaInfo>;
  onSelectSchema?: (schema: SchemaInfo) => void;
}

/** Memoized: only the two rows whose `selected` flips re-render on selection. */
export const EndpointItem = memo(function EndpointItem({
  endpoint,
  selected,
  onSelect,
  flash,
  showSchemaUsage,
  schemaByName,
  onSelectSchema
}: EndpointItemProps) {
  // Full "METHOD /path (— summary)" so a narrow sidebar still reveals the path on hover.
  const label = `${endpoint.method} ${endpoint.path}`;
  const title = endpoint.summary ? `${label} — ${endpoint.summary}` : label;

  const usedSchemas =
    showSchemaUsage && schemaByName
      ? (endpoint.schemas ?? [])
          .map((name) => schemaByName.get(name))
          .filter((s): s is SchemaInfo => s !== undefined)
      : [];

  return (
    <div className="flex flex-col" data-focus-key={endpoint.id}>
      <button
        type="button"
        onClick={() => onSelect(endpoint)}
        title={title}
        className={`group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${
          flash
            ? "bg-accent-soft ring-2 ring-accent/60"
            : selected
              ? "bg-accent-soft ring-1 ring-accent/15"
              : "hover:bg-surface"
        }`}
      >
        <MethodChip method={endpoint.method} className="h-5 min-w-16" />
        <span
          className={`truncate font-mono text-xs transition-colors ${
            selected ? "font-medium text-accent" : "text-stone-500 group-hover:text-stone-800"
          }`}
        >
          {endpoint.path}
        </span>
      </button>

      {usedSchemas.length > 0 && (
        <div className="flex flex-wrap gap-1 pb-1 pl-[4.5rem] pt-0.5">
          {usedSchemas.map((schema) => (
            <button
              key={schema.name}
              type="button"
              onClick={() => onSelectSchema?.(schema)}
              title={`Reference schema ${schema.name}`}
              className="inline-flex items-center gap-1 rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent transition-colors hover:bg-accent/20"
            >
              <span className="opacity-60">{"{ }"}</span>
              <span className="max-w-[8rem] truncate">{schema.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
