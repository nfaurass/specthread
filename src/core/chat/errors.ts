function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function serializeError(err: unknown): { message: string; detail: string } {
  if (err instanceof Error) {
    const detail: string[] = [err.stack ?? `${err.name}: ${err.message}`];
    const extra = err as unknown as Record<string, unknown>;
    for (const key of ["name", "statusCode", "status", "code", "url", "responseBody", "data"]) {
      const value = extra[key];
      if (value !== undefined) {
        detail.push(`${key}: ${typeof value === "string" ? value : safeJson(value)}`);
      }
    }
    if (extra.cause) {
      const cause = extra.cause;
      detail.push(
        `cause: ${cause instanceof Error ? (cause.stack ?? cause.message) : safeJson(cause)}`
      );
    }
    return { message: err.message || err.name || "Unknown error", detail: detail.join("\n\n") };
  }
  return { message: typeof err === "string" ? err : "Unknown error", detail: safeJson(err) };
}

export function statusOf(err: unknown): number | undefined {
  const e = err as Record<string, unknown> | null;
  if (!e) return undefined;
  if (typeof e.statusCode === "number") return e.statusCode;
  if (typeof e.status === "number") return e.status;
  return undefined;
}
