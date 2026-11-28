import type { SpecMeta } from "@/lib/types";

export function computeSpecKey(input: string, meta: SpecMeta | null): string {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) return `url:${normalizeUrl(trimmed)}`;

  const title = meta?.title?.trim();
  if (title) return `api:${title.toLowerCase()}@${(meta?.version ?? "").trim()}`;

  return `hash:${hashString(trimmed)}`;
}

export function specLabel(input: string, meta: SpecMeta | null): string {
  const title = meta?.title?.trim();
  if (title) return title;
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).host || "Untitled spec";
    } catch {}
  }
  return "Untitled spec";
}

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

function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}
