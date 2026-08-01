import { readCappedText } from "@/core/execution/wire";
import { isPrivateHost } from "@/lib/server/net";

/**
 * CORS fallback for spec fetching: the browser tries a spec URL directly first
 * and only calls this when blocked. This route just fetches the raw text
 * server-side (with guards) — parsing still happens on the client.
 */

const ACCEPT = "application/json, application/yaml, text/yaml, text/plain, */*";
const MAX_SPEC_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get("url");
  if (!url) return Response.json({ error: "Missing 'url' parameter." }, { status: 400 });

  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return Response.json({ error: "Invalid URL." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return Response.json({ error: "Only http/https URLs are allowed." }, { status: 400 });
  }
  if (isPrivateHost(target.hostname)) {
    return Response.json(
      { error: "Refusing to fetch a private or loopback host." },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(target, {
      headers: { Accept: ACCEPT },
      signal: controller.signal,
      redirect: "follow"
    });
    if (!res.ok) {
      return Response.json(
        { error: `Upstream responded ${res.status} ${res.statusText}.` },
        { status: 502 }
      );
    }
    return Response.json({ text: await readCappedText(res, MAX_SPEC_BYTES) });
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "Timed out fetching the spec."
        : "Couldn't fetch the spec URL.";
    return Response.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
