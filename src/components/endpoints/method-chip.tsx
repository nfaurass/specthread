import type { HttpMethod } from "@/lib/types";

const STYLES: Partial<Record<HttpMethod, string>> = {
  GET: "text-method-get border-method-get/50 bg-method-get/15",
  POST: "text-method-post border-method-post/50 bg-method-post/15",
  PUT: "text-method-put border-method-put/50 bg-method-put/15",
  PATCH: "text-method-patch border-method-patch/50 bg-method-patch/15",
  DELETE: "text-method-delete border-method-delete/50 bg-method-delete/15",
  HEAD: "text-method-head border-method-head/50 bg-method-head/15",
  OPTIONS: "text-method-options border-method-options/50 bg-method-options/15"
};
const NEUTRAL_STYLE = "text-method-neutral border-method-neutral/50 bg-method-neutral/15";

const METHOD_TONE: Partial<Record<HttpMethod, string>> = {
  GET: "text-method-get bg-method-get/15",
  POST: "text-method-post bg-method-post/15",
  PUT: "text-method-put bg-method-put/15",
  PATCH: "text-method-patch bg-method-patch/15",
  DELETE: "text-method-delete bg-method-delete/15",
  HEAD: "text-method-head bg-method-head/15",
  OPTIONS: "text-method-options bg-method-options/15"
};

export function methodPillClass(method: string): string {
  return METHOD_TONE[method as HttpMethod] ?? "text-method-neutral bg-method-neutral/15";
}

export const SCHEMA_PILL_CLASS = "text-accent bg-accent/15";

export function SchemaChip({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded border border-accent/40 bg-accent/10 px-1 font-mono text-xs font-semibold leading-none tracking-wide text-accent ${className}`}
    >
      {"{ }"}
    </span>
  );
}

interface MethodChipProps {
  method: HttpMethod;
  className?: string;
}

export function MethodChip({ method, className = "" }: MethodChipProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded border px-1 font-mono text-xs font-semibold leading-none tracking-wide ${STYLES[method] ?? NEUTRAL_STYLE} ${className}`}
    >
      {method}
    </span>
  );
}
