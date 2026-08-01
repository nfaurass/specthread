import { SpecLoadError } from "./contract";

const ACCEPT = "application/json, application/yaml, text/yaml, text/plain, */*";

/**
 * Fetch a spec URL. Tries the browser directly first (works for same-origin and
 * CORS-enabled hosts); only on a network/CORS failure does it fall back to the
 * `/api/ingest` proxy, so we never round-trip through the backend needlessly.
 */
export async function fetchSpecText(url: string): Promise<string> {
  try {
    const res = await fetch(url, { headers: { Accept: ACCEPT } });
    // A real HTTP response (even an error status) is authoritative — the proxy
    // would see the same thing, so don't fall back.
    if (!res.ok) {
      throw new SpecLoadError(`Fetching the spec failed (${res.status} ${res.statusText}).`);
    }
    return await res.text();
  } catch (err) {
    if (err instanceof SpecLoadError) throw err;
    return fetchViaProxy(url);
  }
}

async function fetchViaProxy(url: string): Promise<string> {
  let data: { text?: string; error?: string };
  try {
    const res = await fetch(`/api/ingest?url=${encodeURIComponent(url)}`);
    data = (await res.json()) as { text?: string; error?: string };
    if (!res.ok || typeof data.text !== "string") {
      throw new SpecLoadError(data.error ?? "Couldn't fetch that spec URL.");
    }
    return data.text;
  } catch (err) {
    if (err instanceof SpecLoadError) throw err;
    throw new SpecLoadError("Couldn't reach that spec URL (it may be down or blocking access).");
  }
}
