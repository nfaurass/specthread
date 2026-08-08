# How specthread works

The README tells you what it does. This one is about how. The design, the tradeoffs,
and the couple of ideas most of it is built on. If you're reading the code, this is
your map.

> **The one-sentence version:** the spec lives in your browser next to a model. You
> ask in plain words, the model writes a real request, and you run it. The server is
> four small routes that only exist because a browser can't do everything.

## Watch one message go through

You type this against the Petstore spec:

> *"create a pet named Ada"*

Here's the whole trip:

```
you type
   │
   ▼
model reads the spec      (silent lookup: POST /pet)
   │
   ▼
model writes a request    (a card appears, nothing sent yet)
   │
   ▼
you run it                (fires straight from your browser)
```

Step by step:

1. **You ask.** Your text becomes a clean message, along with any endpoint you tagged with a chip.
2. **The model checks its facts.** It silently calls a lookup tool to read the exact
   fields of `POST /pet`. You see a small *"looked up `POST /pet`"* note where it paused.
3. **The model proposes.** It emits one request, with a body shaped like a real `Pet`. That
   act ends its turn, for a reason covered below.
4. **You get a card.** The method, URL, headers, body, and params are all editable. Still nothing sent.
5. **You press Run.** It fires straight from your browser to the real API. The response
   lands under the card.
6. **You follow up:** *"what id did it get?"* The model reads the response back and answers.

That's the loop. Everything below is how each step works.

## Two ideas most of it is built on

Almost every decision in the codebase follows from these two.

### 1. The model proposes. You run.

The model never fires a request. It writes one and hands it over. The decision to send
is always yours, which is why it's safe to point this at any API with your real keys.

### 2. The browser is the app.

Parsing, request building, state, history, and saving are all client-side. The server
holds no session, no database, and no key. It's a set of stateless helpers for the two
things a browser can't do on its own: reach a cross-origin URL, and hold a provider key
long enough to stream a reply.

## The map

Everything the app can do lives under `src/core`, split into four capabilities. Each one
owns a single concern behind a small contract, so changing how it works is a one-line change.

| Capability | Takes | Gives back |
|---|---|---|
| **`parsing/`** | spec text or a URL | endpoints, schemas, servers, security |
| **`chat/`** | a turn | a stream of events (text, a proposal, usage) |
| **`request/`** | a model's proposal | a concrete, runnable HTTP request |
| **`execution/`** | a confirmed request | a result (status, body, media, timing) |

The frontend only ever imports from `@/core`. It never reaches past a contract into the
guts. A fifth file, `context.ts`, sits between your saved settings and these four. Three
small pure functions hand each capability exactly the slice of settings it needs and
nothing more.

And here's the server in full. Four routes, with no state between them.

| Route | Job | Why it has to be server-side |
|---|---|---|
| `POST /api/chat` | stream a model turn | holds your key for one request |
| `POST /api/execute` | run a request | fallback when CORS blocks the browser |
| `GET /api/ingest` | fetch a spec URL | fallback when CORS blocks the browser |
| `POST /api/verify` | check a key and model | a one-token call, so message #1 doesn't surprise you |

## Reading the spec

`core/parsing/openapi.ts` is a small, dependency-light OpenAPI reader. It handles 3.x and
Swagger 2.0, JSON or YAML, with local `$ref`s resolved and cycles guarded. It runs the same
in the browser or on the server, which matters because parsing happens on the client.

It flattens a document into the app's own types. A few parts are worth calling out.

- **Example bodies are generated from the schema.** It walks a schema and builds a sample
  instance. It uses `example`, `default`, and `enum` values when they exist, merges `allOf`,
  recurses into objects and arrays, and fills in plausible primitives like an ISO date for
  `date-time` or a UUID shape for `uuid`. So a proposed `POST` body starts from something the
  right shape.
- **Security is kept intact.** OpenAPI's `security` is an OR-list of AND-lists of scheme names,
  and that structure survives end to end. Per-operation rules override the global one, including
  the `[]` that means "explicitly public."
- **Bad input is handled, not thrown.** Malformed input is a normal case, so parsing returns a
  clear error instead of crashing.

Fetching a spec by URL tries the browser first, and only falls back to `/api/ingest` on a CORS
failure. Even then the proxy only fetches text. Parsing stays on the client.

## The chat engine

The model gets four tools. What each one is allowed to do is where the design lives.

| Tool | What it does | Has an executor? |
|---|---|---|
| **`proposeRequest`** | suggest one concrete request | **No, on purpose** |
| `getEndpointDetails` | read one endpoint's exact params and example body | Yes |
| `getSchemaDetails` | read one schema's shape | Yes |
| `queryResponse` | search a response you already ran | Yes |

### Proposing ends the turn

`proposeRequest` has no executor. In the Vercel AI SDK, a tool call with no `execute` function
ends the turn. So proposing a request is also the model's stop signal. It can't propose a request
and then keep going, and it can't run it.

That means the safety rule (never runs anything) and the control-flow rule (proposing ends the
turn) are the same mechanism, enforced by the SDK rather than by the prompt.

### Index up front, detail on demand

The prompt doesn't put every schema into context, because that would be large and expensive.
It ships a one-line index of every endpoint and schema, and the model pulls full detail for a
specific one only when it needs it, right before proposing. A spec with hundreds of endpoints
stays cheap to run, and the model still can't reference something that isn't there.

### Streaming, in order

The `/api/chat` route reads the model's stream and re-emits its own small SSE protocol, using
plain `data: {json}` frames. Because it reads in order, the parts stay in order: text, a lookup,
more text, a request. So the UI can replay the turn the way the model produced it. Consecutive
silent lookups collapse into one inline *"looked up X and Y"* line where they happened, instead
of listing each call on its own.

### Reading large responses without paying for the whole thing

`core/chat/response-query.ts` is a query engine that runs server-side over a response you already
ran. When the model needs one item in a 500-row list, it doesn't page through the JSON by hand,
which would cost tokens for every row. It writes one `queryResponse` call to filter, project just
the fields it needs, sort, count, or group, and gets back only the answer. Each result carries a
`shape` hint so it can write the exact query in one call.

> **The theme here is token cost.** Truncated previews in history, retries that collapse to just
> the winning run, and responses processed server-side. The model reasons over what actually
> happened without the raw data sitting in the prompt.

## Building the request

When the model proposes, it does not decide the URL. `core/request/` takes the proposal and grounds
it in your configured target. `buildRequestFromProposal` does the checking.

- **Real or rejected.** The proposed method and path are matched against the actual endpoints in
  the spec. No match means the proposal is rejected with a plain message, not turned into a bad
  request. The model can't invent an endpoint.
- **The URL is rebuilt, not trusted.** The final URL is your base URL plus the endpoint's canonical
  path template. Any origin the model added is dropped.
- **Auth comes from the spec.** An apiKey goes wherever the spec says: header, query, or cookie. A
  `basic` scheme builds the Base64 header, and bearer, OAuth2, or OpenID all carry a token. When an
  endpoint accepts several schemes, each becomes a selectable option on the card. Your credentials
  are never asked for in the chat.

Every card stays editable, exports as a `curl`, and rebases to a new base URL or credential if you
change one, without losing your edits. A card that already ran is frozen instead, so its request and
result stay paired.

## Running the request

Execution is browser-first. The request fires straight from your browser to the target API, so your
key never touches the specthread server. Only on a CORS or network failure does it fall back to the
`/api/execute` proxy, which enforces the same limits server-side.

Shared code shapes every response the same way.

- **Bodies are read capped.** Reading stops at your size limit, so a large response can't hang the tab.
- **Text is parsed, media is captured.** JSON, XML, and CSV are parsed. Images, audio, video, and PDFs
  are captured as a data URL and classified, so the UI can show the image or offer the file instead of
  printing JSON.
- **Timing rides along.** Latency, byte size, and a token estimate come back for the metrics strip.

The proxy routes add a best-effort SSRF guard. They refuse loopback, private, and link-local hosts,
including the cloud-metadata address, and only allow http and https. It checks the hostname, not
resolved DNS, so a network egress policy is the real backstop. But it stops the obvious cases.

## The client side

State is split across a few hooks, wired together in one place, the `Workbench`.

| Hook | Owns |
|---|---|
| `useSpec` | ingestion, the endpoint list, selection, collapsed tags |
| `useChat` | the composer, the streaming turn, execution |
| `useConversations` | spec-scoped persistence |
| `useSettings` | the single `Settings` object everything derives from |

`useChat` is written against a controlled message list. It takes `messages` and `setMessages` as
props instead of owning them. So persistence sits underneath it, and none of the streaming or
execution logic changes whether or not chats are being saved.

References are how you point at an endpoint or schema in a message. They're stored in the composer as
plain tokens like `@[GET /pets]` or `@[#Pet]`, so ordering is free and parsing is total. A half-typed
reference is just text and can't break sending.

## Saving conversations

Chats are saved per spec in `localStorage`. This part handles a few failure cases, because browser
storage has a quota, can be corrupt, and can be an old version of your own format.

- **Keyed to a spec** by a forgiving identity: the source URL, else `title@version`, else a content
  hash. Reopen a spec and it resumes its latest chat.
- **Versioned and self-migrating.** Corrupt or out-of-date data falls back to empty, and there's a
  v1-to-v2 migration.
- **Heavy media is stripped before saving.** A base64 image is kept for the live session but swapped
  for a placeholder on disk, so one big response can't fill the quota. Text bodies stay, so the model
  can still read them later.
- **Quota-aware writes.** Saves are debounced, flushed on tab-hide, and if a write hits the limit the
  oldest chat is dropped and the write retried. One large conversation can't block saving for the rest.

And you're in control. Turn saving off, cap it to N per spec, or clear it, all in Settings.

## Where to start reading

If you only have a few minutes in the code, read these.

- **`proposeRequest` with no executor.** Safety and the stop signal are one mechanism.
- **`buildRequestFromProposal`.** The model picks the endpoint. The app builds the URL and rejects
  anything not in the spec.
- **`response-query.ts`.** The query engine that keeps large responses out of the prompt.
- **The retry-collapse in `prompt.ts`.** How history stays both accurate and small.
- **`useConversations`.** Controlled state is what makes persistence a drop-in.

## Built with

[Next.js](https://nextjs.org) with the App Router, and [React](https://react.dev) for the app. The
[Vercel AI SDK](https://sdk.vercel.ai) handles provider-agnostic model calls and tool use, covering
Anthropic, OpenAI, Google, Mistral, or any OpenAI-compatible endpoint. [Zod](https://zod.dev) validates
tool schemas, [Tailwind CSS](https://tailwindcss.com) handles styling, and it's TypeScript throughout,
with [Biome](https://biomejs.dev) for lint and format. The remaining dependencies are small and each do
one job: a YAML parser, `react-markdown` with `remark-gfm` for replies, and `lucide-react` for icons.

That's the system. It does one thing, turning a spec into a conversation you can run, and the code is
small enough to read the whole path in an afternoon.
