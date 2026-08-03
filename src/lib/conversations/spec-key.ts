import type { SpecMeta } from "@/lib/types";

/**
 * A stable, *forgiving* identity for a loaded spec, used to tie a conversation to
 * "the API I'm chatting with". Preference order:
 *   1. the source URL (when loaded from one) — most stable and intuitive;
 *   2. `title@version` — survives whitespace/formatting changes to the same API;
 *   3. a content hash — last resort when there's no URL or title.
 * Total and defensive: it never throws and always returns a non-empty key.
 */
export function computeSpecKey(input: string, meta: SpecMeta | null): string {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) return `url:${normalizeUrl(trimmed)}`;

  const title = meta?.title?.trim();
  if (title) return `api:${title.toLowerCase()}@${(meta?.version ?? "").trim()}`;

  return `hash:${hashString(trimmed)}`;
}

/** A human label for the spec, for the conversation switcher. Never empty. */
export function specLabel(input: string, meta: SpecMeta | null): string {
  const title = meta?.title?.trim();
  if (title) return title;
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).host || "Untitled spec";
    } catch {
      /* fall through */
    }
  }
  return "Untitled spec";
}

/** Canonicalize a URL so trivial differences don't fork the conversation. */
function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.protocol}//${u.host.toLowerCase()}${path}${u.search}`;
  } catch {
    return url.toLowerCase();
  }
}

/** Small, fast, deterministic string hash (FNV-1a, 32-bit) as hex. */
function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}
