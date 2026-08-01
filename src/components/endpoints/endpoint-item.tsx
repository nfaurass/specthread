import { memo } from "react";
import type { Endpoint } from "@/lib/types";
import { MethodChip } from "./method-chip";

interface EndpointItemProps {
  endpoint: Endpoint;
  selected: boolean;
  onSelect: (endpoint: Endpoint) => void;
}

/** Memoized: only the two rows whose `selected` flips re-render on selection. */
export const EndpointItem = memo(function EndpointItem({
  endpoint,
  selected,
  onSelect
}: EndpointItemProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(endpoint)}
      title={endpoint.summary}
      className={`group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${
        selected ? "bg-accent-soft ring-1 ring-accent/15" : "hover:bg-surface"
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
  );
});
