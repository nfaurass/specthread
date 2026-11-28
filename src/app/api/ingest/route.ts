import { readCappedText } from "@/core/execution/wire";
import { isPrivateHost } from "@/lib/server/net";

const ACCEPT = "application/json, application/yaml, text/yaml, text/plain, */*";
const MAX_SPEC_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url).searchParams.get("url");
  if (!url) return Response.json({ error: "No URL given." }, { status: 400 });

  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return Response.json({ error: "That URL isn't valid." }, { status: 400 });
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return Response.json({ error: "Only http and https URLs work." }, { status: 400 });
  }
  if (isPrivateHost(target.hostname)) {
    return Response.json(
      { error: "Can't fetch from a private or local address." },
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
        { error: `The server responded with ${res.status} ${res.statusText}.` },
        { status: 502 }
      );
    }
    return Response.json({ text: await readCappedText(res, MAX_SPEC_BYTES) });
  } catch (err) {
    const message =
      err instanceof Error && err.name === "AbortError"
        ? "The spec took too long to load."
        : "Couldn't fetch that URL.";
    return Response.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
