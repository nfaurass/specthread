import { memo } from "react";
import type { Endpoint, SchemaInfo } from "@/lib/types";
import { MethodChip } from "./method-chip";

interface EndpointItemProps {
  endpoint: Endpoint;
  selected: boolean;
  onSelect: (endpoint: Endpoint) => void;

  flash?: boolean;

  showSchemaUsage?: boolean;

  schemaByName?: Map<string, SchemaInfo>;
  onSelectSchema?: (schema: SchemaInfo) => void;
}

export const EndpointItem = memo(function EndpointItem({
  endpoint,
  selected,
  onSelect,
  flash,
  showSchemaUsage,
  schemaByName,
  onSelectSchema
}: EndpointItemProps) {
  const label = `${endpoint.method} ${endpoint.path}`;
  const title = endpoint.summary ? `${label}: ${endpoint.summary}` : label;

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
        className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
          flash
            ? "bg-accent-soft ring-2 ring-accent/50"
            : selected
              ? "bg-accent-soft"
              : "hover:bg-black/4 dark:hover:bg-white/6"
        }`}
      >
        <MethodChip method={endpoint.method} className="h-5 min-w-14" />
        <span
          className={`truncate font-mono text-xs transition-colors ${
            selected ? "font-medium text-accent" : "text-stone-600 group-hover:text-stone-900"
          }`}
        >
          {endpoint.path}
        </span>
      </button>

      {usedSchemas.length > 0 && (
        <div className="flex flex-wrap gap-1 pb-1 pl-[4.25rem] pt-0.5">
          {usedSchemas.map((schema) => (
            <button
              key={schema.name}
              type="button"
              onClick={() => onSelectSchema?.(schema)}
              title={`Reference schema ${schema.name}`}
              className="inline-flex items-center gap-1 rounded-md bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent transition hover:bg-accent/20"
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
