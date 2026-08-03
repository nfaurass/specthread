/** Input for a provider/model connectivity check. */
export interface VerifyInput {
  providerId: string;
  apiKey: string;
  baseUrl: string;
  modelId: string;
}

/** Outcome of a connectivity check — ok, or a reason plus full detail. */
export interface VerifyResult {
  ok: boolean;
  message: string;
  /** Full technical detail (provider response, stack) for a disclosure. */
  detail?: string;
}

/** Ask the server to confirm a key + model actually work (a one-token call). */
export async function verifyModel(input: VerifyInput): Promise<VerifyResult> {
  try {
    const response = await fetch("/api/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input)
    });
    const data = (await response.json()) as VerifyResult;
    if (typeof data?.ok === "boolean") return data;
    return { ok: false, message: "Unexpected response from the verifier." };
  } catch {
    return { ok: false, message: "Couldn't reach the verifier (network error)." };
  }
}
