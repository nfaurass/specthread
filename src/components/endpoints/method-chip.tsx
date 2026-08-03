import type { HttpMethod } from "@/lib/types";

/**
 * Colored monospace badge for an HTTP method. Static class strings (not built
 * from a template) so Tailwind can see every variant at build time. The common
 * seven get distinct Swagger-style colors; less-common (WebDAV) methods share a
 * warm-neutral tone.
 */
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

/** Color + background only (no border/padding) for inline method reference pills. */
const METHOD_TONE: Partial<Record<HttpMethod, string>> = {
  GET: "text-method-get bg-method-get/15",
  POST: "text-method-post bg-method-post/15",
  PUT: "text-method-put bg-method-put/15",
  PATCH: "text-method-patch bg-method-patch/15",
  DELETE: "text-method-delete bg-method-delete/15",
  HEAD: "text-method-head bg-method-head/15",
  OPTIONS: "text-method-options bg-method-options/15"
};

/** Shared tone for method reference pills, so every surface colors them alike. */
export function methodPillClass(method: string): string {
  return METHOD_TONE[method as HttpMethod] ?? "text-method-neutral bg-method-neutral/15";
}

/** Tone for schema reference pills — distinct from method colors, shared everywhere. */
export const SCHEMA_PILL_CLASS = "text-accent bg-accent/15";

/** Badge marking a schema row/reference, mirroring MethodChip's shape. */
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
  // Height comes from the caller (via `className`) so chips line up with the
  // controls around them — compact in the sidebar, taller in the request row.
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded border px-1 font-mono text-xs font-semibold leading-none tracking-wide ${STYLES[method] ?? NEUTRAL_STYLE} ${className}`}
    >
      {method}
    </span>
  );
}
