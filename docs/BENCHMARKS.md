# Benchmarks

Notes on how specthread's token usage was measured, on what specs, and what the
numbers came out to. The point is to have a record of the method so the results can
be re-run later.

specthread makes two choices that affect token usage: it keeps most of the spec out
of the prompt until the model asks for a specific part, and it reads large responses
server-side instead of putting the whole body in the prompt. This page measures both.

## What was measured

Two things:

1. **Index up front, detail on demand.** The system prompt carries a one-line index
   of every endpoint and schema, and the model pulls full detail for a specific one
   only when it needs it (see [ARCHITECTURE.md](ARCHITECTURE.md)). The comparison is
   against injecting the whole spec into every request instead.
2. **Server-side response querying.** When the model needs one fact from a long
   response, `queryResponse` filters, projects, or aggregates it server-side and
   returns just the answer. The comparison is against putting the raw response body
   in the prompt.

## How

The benchmarks call the project's own code rather than a separate implementation, so
the numbers reflect what actually runs:

- Specs are parsed by `parseSpecDocument`
  ([`src/core/parsing/openapi.ts`](../src/core/parsing/openapi.ts)).
- Both prompts are built by `buildSystemPrompt`
  ([`src/core/chat/prompt.ts`](../src/core/chat/prompt.ts)). The full-injection
  figure is the same builder with every endpoint and schema expanded to full detail,
  so both sides share the same prompt shell and rules and the only difference is
  index lines versus full detail.
- Response queries run through `inspectResponse`
  ([`src/core/chat/response-query.ts`](../src/core/chat/response-query.ts)).

Tokens are counted with the `o200k_base` tokenizer (the encoding GPT-4o and o1 use)
via [`gpt-tokenizer`](https://github.com/niieani/gpt-tokenizer). Each up-front figure
was also computed with the app's own `chars / 4` estimator
([`src/lib/metrics.ts`](../src/lib/metrics.ts)); the two agreed within about two
percentage points, so the results don't depend much on which tokenizer is used.

## Specs used

Public specs across a range of sizes:

| Spec | Source |
|---|---|
| Swagger Petstore | `https://petstore3.swagger.io/api/v3/openapi.json` |
| OpenAI API | `https://github.com/openai/openai-openapi` (`openapi.yaml`) |
| Stripe API | `https://github.com/stripe/openapi` (`openapi/spec3.json`) |
| GitHub REST API | `https://github.com/github/rest-api-description` (`api.github.com.json`) |

The response-query benchmark uses a live GitHub response of 100 issues, 33 fields
each, from `GET https://api.github.com/repos/vercel/next.js/issues?per_page=100&state=all`.

Tooling: [`gpt-tokenizer`](https://github.com/niieani/gpt-tokenizer) for token counts
and [`tsx`](https://github.com/privatenumber/tsx) to run the TypeScript directly. Both
were installed with `--no-save`, so `package.json` and the lockfile are unchanged.

## Result 1: spec context, on demand vs. full injection

Per-request context the model sees, in o200k_base tokens:

| Spec | Endpoints | Full injection | specthread (index) | Difference |
|---|--:|--:|--:|--:|
| Swagger Petstore | 19 | 2,377 | 1,460 | 38.6% |
| OpenAI API | 288 | 150,491 | 41,430 | 72.5% |
| Stripe API | 589 | 153,847 | 37,567 | 75.6% |
| GitHub REST API | 1,220 | 310,359 | 43,429 | 86.0% |

The difference is a median of 74% and grows with the size of the spec. Pulling the
one endpoint's detail the model actually needs adds little on top of the index, so
the per-request figure stays close to the up-front one. Against dumping the raw spec
file into the prompt, the difference is 92 to 98% on the large specs (for GitHub,
44K tokens against 2.52M).

## Result 2: reading responses, query vs. raw body

The 100-issue GitHub response is 127,384 tokens if placed in the prompt. What
`queryResponse` returns for a few ordinary questions:

| Question | Method | Result | Difference |
|---|---|--:|--:|
| How many are open? | `count` | 13 tok | 100% |
| Break down by state | `groupBy` | 23 tok | 100% |
| Top 5 by comments, projected | `sort` + `fields` | 251 tok | 99.8% |
| List all, three columns | `fields` | 1,701 tok | 98.7% |

The results run from 98.7 to 100% smaller than the full body. Aggregations like
`count` and `groupBy` return a small fixed result regardless of how long the list is.

## A few things to keep in mind

- The full-injection figure is the same prompt builder with everything expanded, not
  a padded baseline.
- The percentage depends on spec size: small specs land near 37%, large ones near 86%.
- Stripe's per-request cost goes up if the model pulls every schema an endpoint
  references transitively, since its endpoints have deep schema trees. Pulling just
  the endpoint's own detail stays around 75%.

## Re-running

The figures came from two small scripts that import `parseSpecDocument`,
`buildSystemPrompt`, and `inspectResponse`, run them over the specs and response
listed above, and count the output with `gpt-tokenizer`. The scripts are throwaway
and aren't part of the app, but anything that calls those three functions the same
way lands on the same numbers.
