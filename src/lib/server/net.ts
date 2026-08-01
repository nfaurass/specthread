/**
 * Best-effort SSRF guard for the ingest/execute proxies. Blocks obvious
 * private, loopback, and link-local hosts. Note: this inspects the hostname
 * only — it does not resolve DNS, so it won't catch a public name that points
 * at a private IP. A network-level egress policy is the real backstop.
 */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  // IPv6 loopback (::1), unique-local (fc/fd), link-local (fe80).
  if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
    return true;
  }

  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);
  if (a === 0 || a === 127 || a === 10) return true; // this-host, loopback, private
  if (a === 192 && b === 168) return true; // private
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 169 && b === 254) return true; // link-local (incl. cloud metadata)
  return false;
}
