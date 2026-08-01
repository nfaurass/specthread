import { CodeBlock } from "@/components/ui/code-block";
import { formatBytes } from "@/lib/metrics";
import type { ExecuteResult } from "@/lib/types";

interface ResponsePanelProps {
  result: ExecuteResult;
}

/** Content-only response view, embedded inside the request card's Response tab. */
export function ResponsePanel({ result }: ResponsePanelProps) {
  const ok = result.status >= 200 && result.status < 300;
  const body = result.body === null ? "(empty body)" : JSON.stringify(result.body, null, 2);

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
      </div>
      <CodeBlock code={body} className="border-t border-line" />
    </div>
  );
}
