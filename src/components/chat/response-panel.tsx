"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/ui/code-block";
import { formatBytes } from "@/lib/metrics";
import type { ExecuteResult, ResponseMedia } from "@/lib/types";

interface ResponsePanelProps {
  result: ExecuteResult;
}

export function ResponsePanel({ result }: ResponsePanelProps) {
  const ok = result.status >= 200 && result.status < 300;
  const [pretty, setPretty] = useState(true);
  const canFormat = useMemo(() => canPrettify(result.body), [result.body]);
  const body = useMemo(
    () => formatBody(result.body, canFormat && pretty),
    [result.body, pretty, canFormat]
  );

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-[11px]">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono font-semibold ${
            ok ? "bg-positive/12 text-positive" : "bg-method-delete/12 text-method-delete"
          }`}
        >
          {result.status} {result.statusText}
        </span>
        <span className="text-stone-500">{result.durationMs} ms</span>
        <span className="text-stone-500">{formatBytes(result.sizeBytes)}</span>
        {result.media ? (
          <span className="font-mono text-stone-500">{result.media.mimeType}</span>
        ) : (
          <span className="text-stone-500">~{result.responseTokens} tok</span>
        )}
        {!result.media && canFormat && (
          <button
            type="button"
            onClick={() => setPretty((p) => !p)}
            title={pretty ? "Show the raw response" : "Pretty-print the response"}
            className="ml-auto rounded-full bg-surface px-2.5 py-1 text-[10px] font-medium text-stone-600 shadow-xs ring-1 ring-black/5 transition hover:text-stone-900 dark:ring-white/10"
          >
            {pretty ? "Raw" : "Pretty"}
          </button>
        )}
      </div>
      {result.media ? (
        <MediaView media={result.media} />
      ) : (
        <CodeBlock code={body} className="border-t border-line/60" scroll={false} />
      )}
    </div>
  );
}

function MediaView({ media }: { media: ResponseMedia }) {
  if (media.truncated || !media.dataUrl) {
    return (
      <div className="border-t border-line/60 px-3 py-7 text-center text-xs text-stone-500">
        This {media.kind} response is too big to preview. You can raise the size limit in Settings,
        or open the URL directly.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line/60 bg-surface-sunken p-4">
      <div className="flex justify-center">
        {media.kind === "image" && (
          <img
            src={media.dataUrl}
            alt={media.filename ?? "Response image"}
            className="max-h-72 max-w-full rounded-xl border border-line/60 object-contain shadow-sm"
          />
        )}
        {media.kind === "audio" && <audio controls src={media.dataUrl} className="w-full" />}
        {media.kind === "video" && (
          <video controls src={media.dataUrl} className="max-h-72 max-w-full rounded-xl" />
        )}
        {media.kind === "pdf" && (
          <iframe
            title={media.filename ?? "PDF response"}
            src={media.dataUrl}
            className="h-72 w-full rounded-xl border border-line/60 bg-white"
          />
        )}
        {media.kind === "binary" && (
          <span className="py-4 text-xs text-stone-600">
            Binary response ({media.mimeType}). Download it to open.
          </span>
        )}
      </div>
      <a
        href={media.dataUrl}
        download={media.filename ?? "response"}
        className="inline-flex items-center justify-center gap-1.5 self-center rounded-full bg-surface px-3.5 py-1.5 text-xs font-medium text-stone-700 shadow-xs ring-1 ring-black/5 transition hover:text-stone-900 dark:ring-white/10"
      >
        <Download size={13} />
        Download{media.filename ? ` ${media.filename}` : ""}
      </a>
    </div>
  );
}

function tryParseObject(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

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
