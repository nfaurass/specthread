import { SpecLoadError } from "./contract";

const ACCEPT = "application/json, application/yaml, text/yaml, text/plain, */*";

export async function fetchSpecText(url: string): Promise<string> {
  try {
    const res = await fetch(url, { headers: { Accept: ACCEPT } });

    if (!res.ok) {
      throw new SpecLoadError(`Couldn't fetch the spec (${res.status} ${res.statusText}).`);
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
      throw new SpecLoadError(data.error ?? "Couldn't fetch that URL.");
    }
    return data.text;
  } catch (err) {
    if (err instanceof SpecLoadError) throw err;
    throw new SpecLoadError("Couldn't reach that URL. It might be down or blocking access.");
  }
}
