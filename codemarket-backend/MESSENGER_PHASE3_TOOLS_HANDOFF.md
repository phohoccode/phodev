# Messenger Phase 3 — AI Tools + Live Business Data

## Status

Phase 3 adds bounded OpenAI Responses function calling for current public product data and public policy content. It remains stateless and read-only. It does not expose orders, payments, refund cases, users, seller internals, admin operations, write actions, RAG, browser access, shell access, or account linking.

## Architecture

```text
Messenger webhook
  -> MessengerService (async dispatch and one final Send API message)
  -> AiService (Responses orchestration)
  -> AiToolExecutor (limits, timeout, maintenance, sanitized output/logging)
  -> AiToolRegistry (explicit five-tool allowlist)
  -> ProductsService / PublicPolicyService
  -> Prisma only inside the existing product domain service
  -> safe public DTO
  -> Responses function_call_output
  -> final Luna response
```

The orchestrator replays SDK-normalized response output items plus each matching `function_call_output`. Every Responses request uses `store: false`, disables parallel tool calls, has no SDK retry, and shares one total request deadline. Tool calls run sequentially; there is no long-lived or interactive database transaction around the model loop.

## Tool Registry

`AiToolRegistry` owns a fixed map of five concrete tools. `AiToolExecutor` is the only orchestration entry point: it verifies the allowlist, applies maintenance and timeout behavior, caps serialized output, and emits sanitized observability. There is no dynamic service/method lookup.

## Exposed tools

- `search_products`: searches only products with `status=approved`, `deletedAt=null`, an approved/non-deleted seller, and an active seller user. The requested result count is bounded by `AI_TOOL_MAX_SEARCH_RESULTS` and the domain hard cap of 10.
- `get_product`: returns a public product detail DTO by exact slug. It intentionally does not use the legacy `findBySlug` path because that path expires coupon reservations and therefore writes data.
- `check_stock`: returns `AVAILABLE` or `UNAVAILABLE`. For this digital marketplace, `AVAILABLE` means the public product has a valid, published, non-deleted current product file belonging to it. It never reports a physical quantity.
- `get_warranty_policy`: returns bounded, versioned public guidance about seller support responsibilities. CodeMarket currently has no global fixed warranty duration; product-specific scope must come from the public product description.
- `get_refund_policy`: returns bounded, versioned public refund-policy sections. It cannot inspect or change a customer's refund request.

Each tool has a strict JSON schema with `additionalProperties: false`. Runtime validation is still performed because model/provider input remains untrusted. Unknown tool names, malformed JSON, extra properties, invalid limits, missing records, maintenance, timeouts, domain failures, and oversized output become small typed errors without stack traces or provider/database details.

## Security Boundary

AI code never injects Prisma and cannot submit SQL or select arbitrary fields. Product queries live in `ProductsService` and use dedicated Prisma `select` objects. Returned DTOs omit internal status/rejection/deletion fields, seller/user IDs, emails, file storage keys, payment data, order data, and other private fields. The registry is a fixed map of concrete tool classes; names are never reflected into dynamic service or method calls.

## Public Data Rules

Only current public catalog data and general published policy content can cross the tool boundary. Tool DTOs use VND numeric prices, public category/shop identifiers, public descriptions, version metadata, semantic availability, and optional links derived from `FRONTEND_URL`. They never include authentication, ownership, moderation, storage, order, payment, refund-case, or user fields.

## Product Visibility Rules

A product is visible only when it is approved and not deleted, its seller is approved and not deleted, and the seller's user is active. Draft, pending, rejected, hidden, admin-hidden, deleted, or products belonging to unavailable sellers are excluded at query time.

## Policy Source-of-truth

`PublicPolicyService` is a deterministic, backend-owned, versioned source. Its current content is derived from the existing public refund and seller-policy pages. This is transitional duplication: the frontend pages should eventually consume the same backend/content source so policy text cannot drift.

## Tool Validation and Error Model

Every schema is strict and every execution performs an exact-key runtime check. Safe errors use only these codes: `UNKNOWN_TOOL`, `INVALID_ARGUMENT`, `NOT_FOUND`, `UNAVAILABLE`, `TIMEOUT`, `RESULT_TOO_LARGE`, and `INTERNAL_ERROR`. Raw exceptions and private arguments are never returned to Luna or logs.

## Feature flags and precedence

```text
META_MESSENGER_TEST_REPLY_ENABLED=true
  -> Phase 1 fixed reply; AI is not called

META_MESSENGER_TEST_REPLY_ENABLED=false, MESSENGER_AI_ENABLED=false
  -> receive/acknowledge only; no automated reply

MESSENGER_AI_ENABLED=true, MESSENGER_AI_TOOLS_ENABLED=false
  -> Phase 2 Luna response without any tool definitions

MESSENGER_AI_ENABLED=true, MESSENGER_AI_TOOLS_ENABLED=true
  -> Phase 3 Luna response with the five public tools
```

Both AI flags default to false. Roll out Phase 3 by enabling AI first, confirming Phase 2 health, then enabling tools. Roll back Phase 3 immediately by setting only `MESSENGER_AI_TOOLS_ENABLED=false`; disable all AI replies with `MESSENGER_AI_ENABLED=false`.

## Environment

```dotenv
MESSENGER_AI_TOOLS_ENABLED=false
MESSENGER_AI_MAX_TOOL_ROUNDS=4
MESSENGER_AI_MAX_TOOL_CALLS=6
MESSENGER_AI_TOOL_TIMEOUT_MS=3000
MESSENGER_AI_TOTAL_TIMEOUT_MS=20000
AI_TOOL_MAX_SEARCH_RESULTS=5
AI_TOOL_MAX_RESULT_CHARS=6000
```

`FRONTEND_URL` is reused to create product links. No public domain is embedded in the prompt or tools. Keep secrets only in backend runtime configuration.

## Tool Loop Limits and Maintenance

- Tool rounds: default 4, accepted range 1–8.
- Total tool invocations per message: default 6, accepted range 1–12.
- Tool execution timeout: default 3 seconds, accepted range 100 ms–10 seconds. It includes the maintenance lookup and domain call.
- Total AI orchestration deadline: default 20 seconds, accepted range 1–60 seconds.
- Serialized tool output: default 6,000 Unicode code points, accepted range 500–12,000.
- Search results: default 5, accepted range 1–10; the product service also hard-caps at 10.
- `READ_ONLY` maintenance allows these read-only tools. `HARD` maintenance returns a safe `UNAVAILABLE` tool result without querying business data. The existing effective-state resolution also handles scheduled/expired maintenance.

Logs contain event name, model/prompt version, duration, tool name from the allowlist, success/error code, aggregate round/call counts, and token usage when available. They omit customer text, tool arguments, tool result bodies, call IDs, API keys, and raw errors.

## Logging / Metrics

Successful AI runs record total duration, model, prompt version, rounds, calls, unique allowlisted tool names, and aggregate token usage when provided. Failures record only a typed reason and safe context. Tool logs record duration, success, safe error code, and result count where applicable.

## Verification

```text
npx tsc --noEmit
npx jest --config jest.unit.config.js --runInBand test/unit/ai.service.spec.ts test/unit/ai-tools.spec.ts test/unit/messenger-webhook.spec.ts
npm run test:unit
npm run build
```

Database integration tests require `TEST_DATABASE_URL`. Unit tests validate the exact public Prisma filters/selects without needing a database. No external OpenAI or Meta request is made by automated tests.

## Manual Test

Manual Messenger scenarios after deploying with both AI flags enabled:

1. Ask for a product by a unique name, then use the returned slug to ask for details.
2. Ask whether that product is available; confirm the answer describes digital delivery rather than quantity.
3. Ask a refund-policy question and a warranty/support question.
4. Ask about a missing product; confirm the bot does not invent it.
5. Use an ambiguous phrase such as “gói đó” in a fresh message; confirm it asks for the product name/slug.
6. Ask for an order/payment/refund status; confirm it states that private data is unavailable and hands off to support.
7. Enable `HARD` maintenance and confirm public tools return unavailable without querying product data.
8. Replay one Messenger MID and confirm only one AI request/final reply is dispatched by the existing Phase 1 dedupe boundary.

## Known Limitations

- Policy content currently exists in both backend and frontend and needs a single content source.
- Tool use is model-directed; deterministic schemas and execution boundaries protect data, but answer quality still needs production evaluation.
- Conversations remain stateless, so references to previous Messenger messages require clarification.
- MID dedupe and async dispatch remain in-memory/best-effort from earlier phases.

## Phase 4 / Phase 5 Readiness

- Phase 4 knowledge/RAG can be added as separate read-only, citation-bearing tools behind the same registry/executor limits; it must not be blended into Prisma access or granted private data implicitly.
- Phase 5 conversation memory must introduce explicit retention, consent, deletion, tenant/identity boundaries, and prompt-injection-safe history handling.
- No private data is exposed. A future Phase 4 must add verified PSID-to-user account linking, explicit authorization per resource, audit trails, consent and revocation, and purpose-built order/payment/refund-status DTOs before any private tool is introduced. Public tools must not be widened to serve that data.
