import { stepCountIs, streamText, tool } from "ai";
import { z } from "zod";
import { serializeError } from "@/core/chat/errors";
import { buildSystemPrompt, toModelMessages } from "@/core/chat/prompt";
import { resolveModel } from "@/core/chat/providers";
import { collectResponses, inspectResponse } from "@/core/chat/response-query";
import type { ChatConfig, RequestContext } from "@/core/context";
import { buildRequestFromProposal, type RequestProposal } from "@/core/request";
import type { ChatMessage, Endpoint, SchemaInfo } from "@/lib/types";

interface ChatPayload {
  text: string;
  endpoints: Endpoint[];
  schemas?: SchemaInfo[];
  references?: Endpoint[];
  schemaReferences?: SchemaInfo[];
  context: RequestContext;
  history: ChatMessage[];
  config: ChatConfig;
}

// The model routinely sends numeric/boolean values for query/path/header slots
// (e.g. page_size: 50). Coerce them to strings at the boundary so a type mismatch
// never rejects the tool call — that rejection is what made the model narrate a
// doomed "retrying…" and leave the turn looking cut off. The builder stringifies
// too, so this is belt-and-suspenders that also keeps the schema honest.
const scalarValue = z.union([z.string(), z.number(), z.boolean()]).transform(String);

// Intentionally has NO execute: a tool call without an executor ends the turn,
// which is our natural stop signal. The model can still emit SEVERAL of these in
// one final message (interleaved with text) to propose multiple requests — they
// all surface — but once it proposes, the turn is over, so it can't loop.
const proposeRequestTool = tool({
  description:
    "Propose one concrete HTTP request for the user to review and run. This never executes — the user confirms and runs it. To propose several requests, emit multiple proposeRequest calls in the SAME reply (each preceded by a short line of text). Do not wait for one before adding the next.",
  inputSchema: z.object({
    method: z.string().describe("HTTP method, e.g. GET or POST"),
    path: z
      .string()
      .describe(
        "The exact path template from the spec, e.g. /pets/{petId}. Never a full URL, origin, or base path — put values in pathParams."
      ),
    pathParams: z.record(z.string(), scalarValue).optional().describe("Values for {…} path slots"),
    query: z.record(z.string(), scalarValue).optional().describe("Query string parameters"),
    headers: z.record(z.string(), scalarValue).optional().describe("Extra request headers"),
    body: z.unknown().optional().describe("JSON request body, when the endpoint takes one"),
    rationale: z.string().optional().describe("One short line on why this request")
  })
});

// Turn a finish reason into a user-facing note, or null when the turn ended
// cleanly ("stop" for a normal answer, "tool-calls" when a request was proposed).
// "error" is skipped here — an error part is already emitted inside the loop.
function describeCutoff(reason: string): string | null {
  switch (reason) {
    case "length":
      return "The response was cut off — it reached the max output token limit. Raise “Max tokens” in Settings → Generation (reasoning models spend some of that budget on hidden thinking).";
    case "content-filter":
      return "The provider stopped the response early because its content filter was triggered.";
    default:
      return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  let payload: ChatPayload;
  try {
    payload = (await request.json()) as ChatPayload;
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { text, endpoints, references, context, history, config } = payload;
  const schemas = payload.schemas ?? [];
  const schemaReferences = payload.schemaReferences ?? [];
  if (!config?.apiKey?.trim()) {
    return Response.json(
      { error: "No API key is configured for the selected model." },
      { status: 400 }
    );
  }

  let model: ReturnType<typeof resolveModel>;
  try {
    model = resolveModel(config);
  } catch {
    return Response.json({ error: "Couldn't initialize the selected provider." }, { status: 400 });
  }

  // On-demand schema lookup: the model pulls an endpoint's exact parameters and
  // example body only when it needs them, instead of us shipping every schema.
  const getEndpointDetails = tool({
    description:
      "Fetch the exact parameters and an example request body for one endpoint from the loaded spec. Call this before proposing a request so the body uses the correct fields.",
    inputSchema: z.object({
      method: z.string().describe("HTTP method, e.g. POST"),
      path: z.string().describe("The path template, e.g. /pets/{petId}")
    }),
    execute: async ({ method, path }) => {
      const ep = endpoints.find((e) => e.method === method.toUpperCase() && e.path === path);
      if (!ep) {
        return {
          found: false,
          message: `No endpoint ${method.toUpperCase()} ${path} in the spec.`
        };
      }
      return {
        found: true,
        method: ep.method,
        path: ep.path,
        summary: ep.summary ?? null,
        parameters: ep.parameters,
        exampleBody: ep.exampleBody ?? null
      };
    }
  });

  // On-demand schema lookup: the model pulls a named object's shape (an example
  // instance) only when it needs it, mirroring getEndpointDetails.
  const getSchemaDetails = tool({
    description:
      "Fetch the shape (an example instance) of one named schema/object from the loaded spec. Call this when you need a schema's fields to explain it or build a request body.",
    inputSchema: z.object({
      name: z.string().describe("The schema name, e.g. Pet")
    }),
    execute: async ({ name }) => {
      const schema = schemas.find((s) => s.name === name);
      if (!schema) return { found: false, message: `No schema named ${name} in the spec.` };
      return {
        found: true,
        name: schema.name,
        description: schema.description ?? null,
        example: schema.example
      };
    }
  });

  // On-demand response inspection: the conversation only carries a truncated
  // preview of each run's body, so the model reads deeper via this tool (which
  // searches / pages the full body that already rides along in the history).
  const responses = collectResponses(history);
  const queryResponse = tool({
    description:
      "Query the FULL body of a response the user already ran (conversation previews are truncated). Process it SERVER-SIDE and get back only what you need — never page through a long list by hand. Project fields, filter with where, sort, or aggregate with count/groupBy in ONE call. Every result includes a `shape` (type, array length, sample element keys) so you can build the exact query in a single shot.",
    inputSchema: z.object({
      endpoint: z
        .string()
        .describe(
          "Which response to inspect: its short id (e.g. 'r7', shown as #r7 next to the result — pins that exact run) or 'METHOD /path' (resolves to the latest successful run of that request)."
        ),
      path: z
        .string()
        .optional()
        .describe(
          "Drill into a field first, e.g. 'data' or 'result[2].items'. Do this when the array you want is nested."
        ),
      fields: z
        .array(z.string())
        .optional()
        .describe(
          "Project ONLY these dot-paths from each item, e.g. ['id','title','organization.name'] — returns a compact subset instead of whole objects. Use this to avoid pulling huge records."
        ),
      where: z
        .array(
          z.object({
            field: z.string().describe("Dot-path within each item, e.g. 'organization.name'."),
            op: z.enum(["eq", "ne", "gt", "gte", "lt", "lte", "contains", "exists", "in"]),
            value: z
              .unknown()
              .optional()
              .describe("Operand; omit for 'exists'. 'in' takes an array.")
          })
        )
        .optional()
        .describe(
          "Filter array items by structured predicates, ALL ANDed. e.g. [{field:'license',op:'eq',value:'lov2'}]."
        ),
      sort: z.string().optional().describe("Dot-path to sort array items by before paging."),
      order: z.enum(["asc", "desc"]).optional().describe("Sort direction (default asc)."),
      count: z
        .boolean()
        .optional()
        .describe("Return ONLY the number of matching items — cheapest way to answer 'how many'."),
      groupBy: z
        .string()
        .optional()
        .describe(
          "Return counts of matching items grouped by this dot-path's value (a histogram)."
        ),
      search: z
        .string()
        .optional()
        .describe(
          "Case-insensitive substring to find; narrows array items or locates paths in an object."
        ),
      offset: z.number().int().optional().describe("For array bodies: start index (default 0)."),
      limit: z
        .number()
        .int()
        .optional()
        .describe("For array bodies: max items to return (default 25, max 100).")
    }),
    execute: async (args) => inspectResponse(responses, args)
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));

      try {
        const result = streamText({
          model,
          system: buildSystemPrompt(
            config.systemPrompt,
            endpoints,
            references,
            schemas,
            schemaReferences
          ),
          messages: toModelMessages(history, text),
          tools: {
            getEndpointDetails,
            getSchemaDetails,
            queryResponse,
            proposeRequest: proposeRequestTool
          },
          // Multi-step covers the mandatory silent lookup phase (getEndpointDetails
          // / getSchemaDetails have executors). Headroom so several required
          // lookups can't exhaust the budget before the model proposes; the turn
          // still ends the moment it emits a proposeRequest or a text-only step.
          stopWhen: stepCountIs(16),
          temperature: config.temperature,
          maxOutputTokens: config.maxTokens
        });

        // Read the full stream so tool calls interleave with text in order: a
        // getEndpointDetails call flushes any preceding text into "reasoning";
        // a proposeRequest call surfaces the request; everything else is answer.
        for await (const part of result.fullStream) {
          if (part.type === "text-delta") {
            emit({ type: "text", delta: part.text });
          } else if (part.type === "tool-call") {
            if (part.toolName === "getEndpointDetails") {
              const input = part.input as { method: string; path: string };
              emit({ type: "reasoning", lookup: `${input.method.toUpperCase()} ${input.path}` });
            } else if (part.toolName === "getSchemaDetails") {
              const input = part.input as { name: string };
              emit({ type: "reasoning", lookup: `#${input.name}` });
            } else if (part.toolName === "queryResponse") {
              const input = part.input as { endpoint?: string };
              emit({
                type: "reasoning",
                lookup: `response ${input.endpoint?.trim() || "(unspecified)"}`
              });
            } else if (part.toolName === "proposeRequest") {
              try {
                const built = buildRequestFromProposal(
                  part.input as RequestProposal,
                  endpoints,
                  context
                );
                if (built.ok) {
                  emit({ type: "request", request: built.request, toolCallId: part.toolCallId });
                } else {
                  emit({ type: "error", message: built.error, source: "request" });
                }
              } catch (err) {
                const info = serializeError(err);
                emit({
                  type: "error",
                  message: `Couldn't build the proposed request: ${info.message}`,
                  detail: info.detail,
                  source: "server"
                });
              }
            }
          } else if (part.type === "error") {
            const info = serializeError(part.error);
            emit({ type: "error", message: info.message, detail: info.detail, source: "model" });
          }
        }

        // How did the turn actually end? A clean answer finishes with "stop";
        // proposing a request finishes with "tool-calls". Anything else means the
        // reply was cut short — most often "length" (hit the output-token cap,
        // which hidden reasoning tokens can exhaust even on a short answer). We
        // surface it so a truncated message reads as truncated, not as complete.
        const finishReason = await result.finishReason;
        const cutoff = describeCutoff(finishReason);
        if (cutoff) emit({ type: "error", message: cutoff, source: "cutoff" });

        const usage = await result.totalUsage;
        emit({
          type: "usage",
          inputTokens: usage.inputTokens ?? 0,
          outputTokens: usage.outputTokens ?? 0
        });
      } catch (err) {
        const info = serializeError(err);
        emit({ type: "error", message: info.message, detail: info.detail, source: "provider" });
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform"
    }
  });
}
