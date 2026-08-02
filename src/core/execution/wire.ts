import { estimateTokens } from "@/lib/metrics";
import type { ExecuteResult, MediaKind, ProposedRequest, ResponseMedia } from "@/lib/types";

/**
 * Isomorphic helpers shared by the browser executor and the `/api/execute`
 * proxy, so request serialization and response shaping live in one place.
 */

export function serializeBody(request: ProposedRequest): string | undefined {
  if (request.body === undefined || request.method === "GET" || request.method === "HEAD") {
    return undefined;
  }
  return typeof request.body === "string" ? request.body : JSON.stringify(request.body);
}

/** Bare MIME type from a Content-Type header (drops charset etc.). */
function mimeOf(contentType: string | null): string {
  return (contentType ?? "").split(";")[0].trim().toLowerCase();
}

/** Content types we render as text/JSON rather than capturing as binary media. */
function isTextual(mime: string): boolean {
  if (mime === "") return true; // unknown — safest to treat as text
  return (
    mime.startsWith("text/") ||
    /(json|xml|javascript|ecmascript|csv|yaml|html|x-www-form-urlencoded)/.test(mime)
  );
}

/** Classify a non-textual response into a render kind. Null means "treat as text". */
function classifyMedia(mime: string): MediaKind | null {
  if (isTextual(mime)) return null;
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("video/")) return "video";
  if (mime === "application/pdf") return "pdf";
  return "binary";
}

/** Read a response body, stopping once `maxBytes` is exceeded. */
async function readCappedBytes(
  res: Response,
  maxBytes: number
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const reader = res.body?.getReader();
  if (!reader) {
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { bytes: bytes.slice(0, maxBytes), truncated: bytes.byteLength > maxBytes };
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return { bytes: mergeChunks(chunks), truncated };
}

/** Read a response body as text, stopping once `maxBytes` is exceeded. */
export async function readCappedText(res: Response, maxBytes: number): Promise<string> {
  const { bytes } = await readCappedBytes(res, maxBytes);
  return new TextDecoder().decode(bytes);
}

/** Base64-encode bytes, working in both the browser and Node. */
function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Best-effort download filename from Content-Disposition, falling back to the URL. */
function filenameFor(res: Response): string | undefined {
  const disposition = res.headers.get("content-disposition");
  const match = disposition?.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
  if (match) return decodeURIComponent(match[1].replace(/"$/, ""));
  try {
    const name = new URL(res.url).pathname.split("/").filter(Boolean).at(-1);
    return name || undefined;
  } catch {
    return undefined;
  }
}

function mergeChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function parseBody(text: string, contentType: string | null): unknown {
  if (!text) return null;
  const trimmed = text.trimStart();
  const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[");
  if (contentType?.includes("json") || looksJson) {
    try {
      return JSON.parse(text);
    } catch {
      // Content-Type lied, or truncated by the size cap — fall back to raw text.
    }
  }
  return text;
}

/**
 * Read a fetch Response (capped) and shape it into the app's ExecuteResult.
 * Textual bodies become parsed text/JSON; images/audio/video/pdf/binary are
 * captured as a data URL so the UI can render or offer them for download.
 */
export async function buildResult(
  res: Response,
  maxBytes: number,
  startedAt: number
): Promise<ExecuteResult> {
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const contentType = res.headers.get("content-type") ?? undefined;
  const mime = mimeOf(contentType ?? null);
  const kind = classifyMedia(mime);
  const base = { status: res.status, statusText: res.statusText, headers, contentType };

  if (kind) {
    const { bytes, truncated } = await readCappedBytes(res, maxBytes);
    const mimeType = mime || "application/octet-stream";
    const media: ResponseMedia = {
      kind,
      mimeType,
      dataUrl: truncated ? "" : `data:${mimeType};base64,${bytesToBase64(bytes)}`,
      filename: filenameFor(res),
      truncated
    };
    return {
      ...base,
      body: null,
      media,
      durationMs: Date.now() - startedAt,
      sizeBytes: bytes.byteLength,
      responseTokens: 0
    };
  }

  const text = await readCappedText(res, maxBytes);
  return {
    ...base,
    body: parseBody(text, contentType ?? null),
    durationMs: Date.now() - startedAt,
    sizeBytes: new TextEncoder().encode(text).length,
    responseTokens: estimateTokens(text)
  };
}

/** A synthetic result for failures (network, CORS, timeout) — status 0. */
export function errorResult(message: string, startedAt: number): ExecuteResult {
  return {
    status: 0,
    statusText: message,
    headers: {},
    body: { error: message },
    durationMs: Date.now() - startedAt,
    sizeBytes: 0,
    responseTokens: 0
  };
}
