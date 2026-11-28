export interface VerifyInput {
  providerId: string;
  apiKey: string;
  baseUrl: string;
  modelId: string;
}

export interface VerifyResult {
  ok: boolean;
  message: string;

  detail?: string;
}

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
