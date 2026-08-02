import type { ModelMessage } from "ai";
import type { ChatMessage, Endpoint, ProposedRequest } from "@/lib/types";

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
  references: Endpoint[] | undefined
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

  if (references && references.length > 0) {
    sections.push(
      "",
      "The user referenced these — prioritize them (full details below, no lookup needed):",
      references.map(describeEndpoint).join("\n\n")
    );
  }

  sections.push(
    "",
    "Rules:",
    "- Before proposing a request for an endpoint, call the getEndpointDetails tool (method, path) to fetch its exact parameters and example request body, then build the request to match that shape. Never invent, rename, or drop required fields. (Endpoints already shown with full details above don't need a lookup.)",
    "- Look up endpoint details SILENTLY. Do not announce it or narrate your process — never say things like 'let me fetch the schema' or 'I need to check the endpoint'. Just call the tool, then give your final answer directly.",
    "- To propose an HTTP request you MUST call the proposeRequest tool. Never write a request — its method, URL, headers, body, or a line like `[Proposed request: ...]` — as text, markdown, or JSON. Only tool proposals are runnable.",
    "- Never ask the user to type API keys, tokens, secrets, or Authorization values into the chat. If a request needs auth, tell them to set it in the Target API config (the key icon in the top bar) or in provider Settings — credentials must never appear in the conversation.",
    "- When you show JSON or code in your reply, always wrap it in a fenced code block (```json … ```) so it renders correctly.",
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

/**
 * Serialize the prior conversation + current message into model messages. Past
 * proposals are replayed as real tool-call / tool-result pairs (not text), so
 * the model understands the loop and never learns to write proposals as prose.
 */
export function toModelMessages(history: ChatMessage[], current: string): ModelMessage[] {
  const messages: ModelMessage[] = [];

  for (const m of history) {
    if (m.role === "user") {
      if (m.text.trim()) messages.push({ role: "user", content: m.text });
      continue;
    }

    if (m.request && m.toolCallId) {
      const content: Array<
        | { type: "text"; text: string }
        | { type: "tool-call"; toolCallId: string; toolName: string; input: unknown }
      > = [];
      if (m.text.trim()) content.push({ type: "text", text: m.text });
      content.push({
        type: "tool-call",
        toolCallId: m.toolCallId,
        toolName: "proposeRequest",
        input: proposalInput(m.request)
      });
      messages.push({ role: "assistant", content });

      const output = m.result
        ? `HTTP ${m.result.status} ${m.result.statusText}\n${clip(JSON.stringify(m.result.body))}`
        : "The user has not run this request yet.";
      messages.push({
        role: "tool",
        content: [
          {
            type: "tool-result",
            toolCallId: m.toolCallId,
            toolName: "proposeRequest",
            output: { type: "text", value: output }
          }
        ]
      });
      continue;
    }

    if (m.text.trim()) messages.push({ role: "assistant", content: m.text });
  }

  messages.push({ role: "user", content: current });
  return messages;
}
