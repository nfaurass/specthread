"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/ui/code-block";
import { formatBytes } from "@/lib/metrics";
import type { ExecuteResult, ResponseMedia } from "@/lib/types";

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
    <div className="min-w-0">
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
        {result.media ? (
          <span className="font-mono text-stone-500">{result.media.mimeType}</span>
        ) : (
          <span className="text-stone-600">~{result.responseTokens} tok</span>
        )}
        {!result.media && canFormat && (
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
      {result.media ? (
        <MediaView media={result.media} />
      ) : (
        <CodeBlock code={body} className="border-t border-line" scroll={false} />
      )}
    </div>
  );
}

/** Render a binary/media response: images/audio/video/pdf inline, anything else as a download. */
function MediaView({ media }: { media: ResponseMedia }) {
  if (media.truncated || !media.dataUrl) {
    return (
      <div className="border-t border-line px-3 py-6 text-center text-xs text-stone-600">
        This {media.kind} response is too large to preview. Raise the response size limit in
        Settings → Requests, or open the request URL directly.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line bg-surface-sunken p-3">
      <div className="flex justify-center">
        {media.kind === "image" && (
          // biome-ignore lint/performance/noImgElement: raw API bytes as a data URL — next/image can't optimize these
          <img
            src={media.dataUrl}
            alt={media.filename ?? "Response image"}
            className="max-h-72 max-w-full rounded-md border border-line object-contain"
          />
        )}
        {media.kind === "audio" && (
          // biome-ignore lint/a11y/useMediaCaption: arbitrary API response has no caption track
          <audio controls src={media.dataUrl} className="w-full" />
        )}
        {media.kind === "video" && (
          // biome-ignore lint/a11y/useMediaCaption: arbitrary API response has no caption track
          <video controls src={media.dataUrl} className="max-h-72 max-w-full rounded-md" />
        )}
        {media.kind === "pdf" && (
          <iframe
            title={media.filename ?? "PDF response"}
            src={media.dataUrl}
            className="h-72 w-full rounded-md border border-line bg-white"
          />
        )}
        {media.kind === "binary" && (
          <span className="py-4 text-xs text-stone-600">
            Binary response ({media.mimeType}) — download to open.
          </span>
        )}
      </div>
      <a
        href={media.dataUrl}
        download={media.filename ?? "response"}
        className="inline-flex items-center justify-center gap-1.5 self-center rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-stone-300 hover:bg-surface-sunken"
      >
        <Download size={13} />
        Download{media.filename ? ` ${media.filename}` : ""}
      </a>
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
