import type { HttpMethod } from "@/lib/types";

const STYLES: Partial<Record<HttpMethod, string>> = {
  GET: "text-method-get bg-method-get/12",
  POST: "text-method-post bg-method-post/12",
  PUT: "text-method-put bg-method-put/12",
  PATCH: "text-method-patch bg-method-patch/12",
  DELETE: "text-method-delete bg-method-delete/12",
  HEAD: "text-method-head bg-method-head/12",
  OPTIONS: "text-method-options bg-method-options/12"
};
const NEUTRAL_STYLE = "text-method-neutral bg-method-neutral/12";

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
      className={`inline-flex shrink-0 items-center justify-center rounded-md bg-accent/12 px-1 font-mono text-[11px] font-semibold leading-none tracking-wide text-accent ${className}`}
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
      className={`inline-flex shrink-0 items-center justify-center rounded-md px-1 font-mono text-[11px] font-semibold leading-none tracking-wide ${STYLES[method] ?? NEUTRAL_STYLE} ${className}`}
    >
      {method}
    </span>
  );
}
