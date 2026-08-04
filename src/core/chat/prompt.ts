import type { ModelMessage } from "ai";
import type {
  ChatMessage,
  Endpoint,
  ExecuteResult,
  ProposedRequest,
  SchemaInfo
} from "@/lib/types";
import { responseHandle, responseLabel, shapeOf } from "./response-query";

/** Full detail for a referenced schema: name, description, and an example shape. */
function describeSchema(schema: SchemaInfo): string {
  const head = `#${schema.name}${schema.description ? ` — ${schema.description}` : ""}`;
  return `${head}\n  example: ${clip(JSON.stringify(schema.example), 1200)}`;
}

/** Summarize a run result for the model: a stable handle to pin this exact run,
 * a small preview, and a pointer to queryResponse for anything the preview cuts. */
function describeResult(result: ExecuteResult, handle: string, label: string): string {
  const line = `[#${handle} · ${label}] HTTP ${result.status} ${result.statusText}`;
  if (result.media) {
    return `${line}\n[${result.media.kind} response: ${result.media.mimeType}, ${result.sizeBytes} bytes — shown to the user, not included here]`;
  }
  const full = JSON.stringify(result.body) ?? "null";
  if (full.length <= 600) return `${line}\n${full}`;
  const shape = JSON.stringify(shapeOf(result.body));
  return `${line}\n${clip(full, 600)}\n[Preview truncated — full body is ${full.length} chars. Shape: ${shape}. Do NOT page through it by hand or assume data is missing: call queryResponse(endpoint: "${handle}", …) and process it server-side — project with fields, filter with where, or aggregate with count/groupBy.]`;
}

function describeEndpoint(endpoint: Endpoint): string {
  const lines = [
    `${endpoint.method} ${endpoint.path}${endpoint.summary ? ` — ${endpoint.summary}` : ""}`
  ];
  if (endpoint.parameters.length > 0) {
    const params = endpoint.parameters
      .map((p) => `${p.name} (${p.location}${p.required ? ", required" : ""}: ${p.type})`)
      .join(", ");
    lines.push(`  params: ${params}`);
  }
  if (endpoint.exampleBody !== undefined) {
    lines.push(`  example request body: ${clip(JSON.stringify(endpoint.exampleBody), 1200)}`);
  }
  return lines.join("\n");
}

/**
 * Build the system prompt: the user's instructions, a compact index of every
 * endpoint (cheap awareness), and full detail only for referenced ones. The
 * model pulls any other endpoint's schema on demand via getEndpointDetails, so
 * we never dump every schema up front. Firm rules keep proposals in the tool.
 */
export function buildSystemPrompt(
  systemPrompt: string,
  endpoints: Endpoint[],
  references: Endpoint[] | undefined,
  schemas: SchemaInfo[] = [],
  schemaReferences: SchemaInfo[] = []
): string {
  const index = endpoints
    .map((e) => `- ${e.method} ${e.path}${e.summary ? ` — ${e.summary}` : ""}`)
    .join("\n");

  const sections = [
    systemPrompt.trim(),
    "",
    "Endpoints in the loaded spec — use ONLY these (never invent endpoints):",
    index || "(none)"
  ];

  if (schemas.length > 0) {
    const schemaIndex = schemas
      .map((s) => `- #${s.name}${s.description ? ` — ${s.description}` : ""}`)
      .join("\n");
    sections.push(
      "",
      "Named schemas in the spec (fetch a shape with getSchemaDetails when needed):",
      schemaIndex
    );
  }

  if (references && references.length > 0) {
    sections.push(
      "",
      "The user referenced these endpoints — prioritize them (full details below, no lookup needed):",
      references.map(describeEndpoint).join("\n\n")
    );
  }

  if (schemaReferences.length > 0) {
    sections.push(
      "",
      "The user referenced these schemas — prioritize them (shapes below, no lookup needed):",
      schemaReferences.map(describeSchema).join("\n\n")
    );
  }

  sections.push(
    "",
    "Rules:",
    "- Reference an endpoint inline as a backticked `METHOD /path` (e.g. `GET /pets/{petId}`) and a schema as `#SchemaName` (e.g. `#Pet`), so each renders as a colored chip. Never put a reference in a fenced code block, and never write a full request (URL, headers, body, or JSON) as text.",
    "- ALWAYS call getSchemaDetails(name) before you describe, reference, or use ANY schema — every time, even a simple or already-listed one. Do it SILENTLY (no narration).",
    "- Only call the proposeRequest tool when the user clearly wants to run or try a concrete request AND you are confident which endpoint and inputs to use. If you are unsure, or the question is conceptual/explanatory, do NOT propose — explain and reference endpoints inline instead. When in doubt, ask a brief clarifying question rather than guessing a request.",
    "- When the user asks for several things (e.g. create a user, then fetch it, then delete it), answer in ONE message: write a short line introducing the first step and emit a proposeRequest for it, then the next line and its proposeRequest, and so on — all in the same reply. Emit one proposeRequest per request. Once you have proposed the requests your turn is complete; do NOT repeat a request you already proposed, and do NOT restate them afterward.",
    "- ALWAYS call getEndpointDetails(method, path) immediately before EVERY proposeRequest — every time, no exceptions, even for a trivial GET or an endpoint already described above. Build the request to match exactly what it returns; never invent, rename, or drop required fields.",
    "- Run-response previews in the conversation are TRUNCATED. To answer anything about what a request returned — especially finding a specific item in a long list or a value deep in the JSON — call queryResponse and use its result. NEVER tell the user data is missing or the response was cut off; look it up instead.",
    "- queryResponse processes the response SERVER-SIDE so you spend tokens only on the answer, not the raw data. For a big list, do it in ONE call: `fields` to project just the columns you need (e.g. ['id','title']), `where` to filter (e.g. [{field:'license',op:'eq',value:'lov2'}]), `sort`+`limit` for top-N, `count` for 'how many', `groupBy` for a breakdown. NEVER page through a long array by hand to find or tally something — that wastes tokens. Each result carries a `shape` (array length + element keys); use it to write the exact query, then use those keys in fields/where.",
    '- Each run\'s result is tagged with a short id like `#r7` next to it. To inspect a specific response, pass that id as `endpoint` (e.g. queryResponse(endpoint: "r7", …)) — it pins that exact run, which matters when two requests look almost identical. A plain `METHOD /path` also works and resolves to the latest SUCCESSFUL run of that request, so if a request was retried you get the good result, not the old failed one. Do ONE lookup with the right id rather than guessing several times.',
    "- You get exactly ONE chance to propose a request per turn, then the user runs it — you do NOT run it yourself and you cannot retry within the turn. So NEVER narrate a retry: no 'retrying…', 'let me try again', or 'that value needs to be a string'. If an input needs correcting, just emit the single corrected proposeRequest, silently. Numbers and booleans are fine as query/path/header values — they're coerced for you.",
    "- Look up endpoint details, schema details, and response contents SILENTLY. Do not announce it or narrate your process — never say things like 'let me fetch the schema' or 'the response got cut off'. Just call the tools and write the actual answer.",
    "- To propose an HTTP request you MUST call the proposeRequest tool. Never write a request — its method, URL, headers, body, or a line like `[Proposed request: ...]` — as text, markdown, or JSON. Only tool proposals are runnable.",
    "- In proposeRequest, `path` MUST be the exact path template from the spec (e.g. `/pets/{petId}`). NEVER include a full URL, server, origin, or base path — the configured base URL is applied for you. Put path values in pathParams, not baked into the path.",
    "- Never ask the user to type API keys, tokens, secrets, or Authorization values into the chat. If a request needs auth, tell them to set it in the Target API config (the key icon in the top bar) or in provider Settings — credentials must never appear in the conversation.",
    "- When you show non-endpoint JSON or code, wrap it in a fenced code block (```json … ```) so it renders correctly.",
    "- You propose; the user reviews and runs. You never see a response unless the user actually runs the request."
  );

  return sections.join("\n");
}

/** Truncate long serialized bodies so history doesn't balloon the prompt. */
function clip(text: string, max = 800): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function proposalInput(request: ProposedRequest): Record<string, unknown> {
  return {
    method: request.method,
    path: request.target?.pathTemplate ?? request.url,
    ...(request.body !== undefined ? { body: request.body } : {})
  };
}

type AssistantContent =
  | { type: "text"; text: string }
  | { type: "tool-call"; toolCallId: string; toolName: string; input: unknown };

type ToolContent = {
  type: "tool-result";
  toolCallId: string;
  toolName: string;
  output: { type: "text"; value: string };
};

/** Identity of an actually-fired request: same method + URL + body = same call. */
function runSignature(request: ProposedRequest): string {
  return `${request.method} ${request.url} ${JSON.stringify(request.body ?? null)}`;
}

/**
 * Part ids whose run has been superseded by a later run of the IDENTICAL request
 * (same method + URL + body). When the model re-proposes a request that already
 * ran, the older run's body preview would be replayed into context on every turn
 * for nothing — the model should reason over the winning run (latest 2xx, else
 * latest). We drop the losers from history entirely so they cost zero tokens; the
 * winner still carries the data, and every run stays reachable on demand via the
 * queryResponse index (which never touches context until the model calls it).
 */
function supersededPartIds(history: ChatMessage[]): Set<string> {
  const groups = new Map<string, { id: string; ok: boolean }[]>();
  for (const m of history) {
    if (m.role !== "assistant") continue;
    for (const part of m.parts ?? []) {
      // Only fired, non-media runs collapse; media replays a short line already.
      if (part.type !== "request" || !part.result || part.result.media) continue;
      const sig = runSignature(part.request);
      const list = groups.get(sig) ?? [];
      list.push({ id: part.id, ok: part.result.status >= 200 && part.result.status < 300 });
      groups.set(sig, list);
    }
  }

  const superseded = new Set<string>();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    // Winner = the latest 2xx run, or the latest run overall when none succeeded.
    let winner = list[list.length - 1];
    for (const item of list) if (item.ok) winner = item;
    for (const item of list) if (item.id !== winner.id) superseded.add(item.id);
  }
  return superseded;
}

/**
 * Serialize the prior conversation + current message into model messages. Each
 * assistant turn's ordered parts become interleaved text and real proposeRequest
 * tool-call blocks, with the matching tool-results in a following tool message —
 * so the model sees a coherent loop and never learns to write proposals as prose.
 * Superseded duplicate runs are omitted so retries don't re-spend context tokens.
 */
export function toModelMessages(history: ChatMessage[], current: string): ModelMessage[] {
  const messages: ModelMessage[] = [];
  const superseded = supersededPartIds(history);

  for (const m of history) {
    if (m.role === "user") {
      if (m.text.trim()) messages.push({ role: "user", content: m.text });
      continue;
    }

    const content: AssistantContent[] = [];
    const toolResults: ToolContent[] = [];
    for (const part of m.parts ?? []) {
      if (part.type === "text") {
        if (part.text.trim()) content.push({ type: "text", text: part.text });
        continue;
      }
      // Lookups are a UI-only affordance — never replayed into model history.
      if (part.type === "lookups") continue;
      if (!part.toolCallId) continue;
      // Drop a superseded duplicate run entirely — both its tool-call echo and its
      // result body. Pairing stays consistent because we own both sides here.
      if (superseded.has(part.id)) continue;
      content.push({
        type: "tool-call",
        toolCallId: part.toolCallId,
        toolName: "proposeRequest",
        input: proposalInput(part.request)
      });
      const output = part.result
        ? describeResult(part.result, responseHandle(part.id), responseLabel(part.request))
        : "The user has not run this request yet.";
      toolResults.push({
        type: "tool-result",
        toolCallId: part.toolCallId,
        toolName: "proposeRequest",
        output: { type: "text", value: output }
      });
    }

    if (content.length > 0) messages.push({ role: "assistant", content });
    if (toolResults.length > 0) messages.push({ role: "tool", content: toolResults });
  }

  messages.push({ role: "user", content: current });
  return messages;
}
