"use client";

import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/ui/code-block";
import { formatBytes } from "@/lib/metrics";
import type { ExecuteResult } from "@/lib/types";

interface ResponsePanelProps {
  result: ExecuteResult;
}

/** Content-only response view, embedded inside the request card's Response tab. */
export function ResponsePanel({ result }: ResponsePanelProps) {
  const ok = result.status >= 200 && result.status < 300;
  const [pretty, setPretty] = useState(true);
  const canFormat = useMemo(() => canPrettify(result.body), [result.body]);
  const body = useMemo(
    () => formatBody(result.body, canFormat && pretty),
    [result.body, pretty, canFormat]
  );

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-[11px]">
        <span
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-semibold ${
            ok ? "bg-method-get/15 text-method-get" : "bg-method-delete/15 text-method-delete"
          }`}
        >
          {result.status} {result.statusText}
        </span>
        <span className="text-stone-600">{result.durationMs} ms</span>
        <span className="text-stone-600">{formatBytes(result.sizeBytes)}</span>
        <span className="text-stone-600">~{result.responseTokens} tok</span>
        {canFormat && (
          <button
            type="button"
            onClick={() => setPretty((p) => !p)}
            title={pretty ? "Show the raw response" : "Pretty-print the response"}
            className="ml-auto rounded border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-800"
          >
            {pretty ? "Raw" : "Pretty"}
          </button>
        )}
      </div>
      <CodeBlock code={body} className="border-t border-line" />
    </div>
  );
}

/** Parse text into an object/array if it looks like JSON; otherwise undefined. */
function tryParseObject(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

/** True when a body can meaningfully switch between pretty and raw. */
function canPrettify(body: unknown): boolean {
  if (body === null || body === undefined) return false;
  if (typeof body === "string") return tryParseObject(body) !== undefined;
  return typeof body === "object";
}

function formatBody(body: unknown, pretty: boolean): string {
  if (body === null || body === undefined) return "(empty body)";
  if (typeof body === "string") {
    if (!pretty) return body;
    const parsed = tryParseObject(body);
    return parsed === undefined ? body : JSON.stringify(parsed, null, 2);
  }
  return pretty ? JSON.stringify(body, null, 2) : JSON.stringify(body);
}
