# Messenger Phase 5 — Conversation Memory + Account Linking

## Status

Implemented behind default-off feature flags. Prisma schema validation/generation, backend build, frontend typecheck, targeted tests, and the full backend unit suite pass. The migration was not applied because `TEST_DATABASE_URL` is not configured; no production-like database was touched.

## Architecture

```text
Meta webhook (fast ACK)
  -> normalized pageId + PSID + MID
  -> persistent conversation/message + unique MID dedupe
  -> summary + bounded recent turns
  -> trusted link context (server-only)
  -> context-filtered AI tool registry
  -> owner-filtered domain service query
  -> minimized tool result
  -> OpenAI Responses API (store: false)
  -> outbound PENDING -> Meta Send API -> SENT/FAILED
```

Application-owned MySQL history is authoritative for continuity. OpenAI-hosted conversation state is intentionally not used. `gpt-5.6-luna` supports the Responses API and function calling according to the [official model documentation](https://developers.openai.com/api/docs/models/gpt-5.6-luna).

## Database Models

- `MessengerConversation`: Page-scoped participant, nullable CodeMarket user link, explicit link/conversation status, summary metadata, timestamps.
- `MessengerMessage`: inbound/outbound role, sender type, text, Meta message ID, occurrence time, and delivery status.
- `MessengerAccountLinkToken`: SHA-256 token hash, expiry, consumed/revoked timestamps, and owning conversation.

The User relation uses `onDelete: SetNull`; message/token children use `onDelete: Cascade` from the Messenger conversation.

## Conversation Identity

Conversation identity is `@@unique([pageId, psid])`. PSID is never treated as globally unique and is never treated as CodeMarket authentication.

## Persistent MID Dedupe

Inbound uniqueness is `@@unique([pageId, messengerMessageId])`. The service attempts to persist before AI processing; Prisma `P2002` means duplicate and skips the turn. This is restart-safe, multi-instance-safe, and race-safe. Meta's Send API returns a `message_id` alongside the Page-scoped recipient in the [Meta-maintained Messenger Platform collection](https://www.postman.com/meta/messenger-platform-api/documentation/iyp204x/messenger-platform-api); outbound IDs are stored when available.

## Message Persistence

Every accepted inbound text is stored as `INBOUND/USER/CUSTOMER/RECEIVED` before automated processing. Every reply is stored as `OUTBOUND/ASSISTANT/AI/PENDING`, then changed to `SENT` with the Meta message ID or `FAILED`. Echo, attachment-only, delivery/read receipt, and unsupported events remain ignored.

## Context Builder

When memory is enabled, `MessengerConversationService` loads the saved summary plus the latest configured number of delivered/received messages, excludes the current inbound message, restores chronological order, and applies a total character budget. The current text is appended exactly once by `AiService`.

History is untrusted continuity data. It cannot grant identity, ownership, price, payment, order, or refund truth; live tools re-query domain data.

## Summary Strategy

After the configured number of new messages, the application sends the previous summary plus the next transcript window to the same Luna model with reasoning effort `none`, a small output limit, and `store: false`. Summary text is privacy-minimized and instruction content inside transcript/previous summary is explicitly untrusted. Failure leaves prior context usable. `summaryRevision` provides optimistic concurrency control so a stale summarizer cannot overwrite a newer summary.

## Account Linking Flow

```text
Messenger PSID
  -> request_account_link signal
  -> application creates one-time link token
  -> CodeMarket /account/connect-messenger
  -> existing website login
  -> explicit confirm
  -> authenticated userId binding
```

The model only signals `REQUEST_ACCOUNT_LINK`. `MessengerService` creates and appends the URL after model generation, so Luna never receives PSID, userId, raw token, or link URL. The confirmation endpoint accepts only `token`; userId comes from `@CurrentUser("id")`.

## Link Token Security

- 32 cryptographically random bytes encoded with base64url.
- Only SHA-256 is stored; raw token is returned once for the website URL.
- Default 15-minute TTL, configurable only within 10–30 minutes.
- Single-use guarded update and row lock in a short DB-only transaction.
- Issuance is serialized by a conversation row lock; older pending tokens are revoked.
- Per-conversation issue limit defaults to three during the TTL window; HTTP confirmation is throttled.
- `token` and `link_token` query parameters are redacted by the request URL sanitizer.
- The frontend moves the token from the query string to session storage and replaces browser history immediately; the page sets `noindex`, `nofollow`, and `Referrer-Policy: no-referrer`.

No OpenAI, Meta, mail, or other external request occurs inside a linking transaction.

## Link Status

Lifecycle is explicit: `UNLINKED`, `PENDING`, `LINKED`, `REVOKED`. A conversation already linked to another user is never silently overwritten. User has no unique link constraint, so one CodeMarket account may link multiple Page/PSID conversations. A blocked, deleted, revoked, or missing user link is treated as unlinked by trusted-context resolution.

## Unlink/Revoke

Authenticated users can list minimal connection records at `/dashboard/settings/messenger` and unlink one. Unlink atomically clears `userId`, marks `REVOKED`, revokes pending tokens, and writes an audit event. Message history is retained. Logout or normal session expiry does not unlink.

## Trusted AI Context

Server-only tool context contains `conversationId`, `linkedUserId` when verified, and a linked boolean. Page ID and PSID remain inside Messenger persistence/orchestration and are never serialized into model input. Private executors reload the conversation and active, email-verified, non-deleted User before every domain query.

## Public vs Private Tool Registration

Unlinked requests expose existing public tools plus `request_account_link` when linking is enabled. They do not contain private tool definitions. Linked requests expose public tools plus private tools only when both linking and private-tool flags allow it. Runtime registry validation repeats the scope check, so a fabricated function call cannot bypass registration.

## Private Tools

### get_my_orders

- Input: optional status and limit 1–10; no userId.
- Ownership: `Order.userId = trusted linkedUserId` is part of the Prisma predicate.
- Output: order number, public status, total, timestamps, and up to five product titles.
- Excludes internal IDs, seller details, coupons, gateway metadata, notes, and fraud/administrative data.

### get_order_status

- Input: `orderIdOrCode`; no userId.
- Ownership: resolves by ID/order number only inside the linked user's non-deleted orders.
- Output: public order number/status, total, timestamps, and product titles.
- An absent or other-owned order produces the same `NOT_FOUND` response.

### get_payment_status

- Input: `orderIdOrCode`; no userId.
- Ownership: first resolves an order with the linked user in the DB predicate.
- Output: normalized order/payment status, safe method, amount, and timestamps; expired pending links become `EXPIRED`.
- Excludes checkout URL, QR, provider transaction IDs/data, raw webhook, bank fields, signatures, and failure internals.

### get_refund_status

- Input: `orderIdOrCode`; no userId.
- Ownership: refund query always includes `buyerId = trusted linkedUserId`.
- Output: refund ID, public order number/product title, status, amount, customer reason, and lifecycle timestamps.
- Excludes bank destination, provider metadata, admin note, processor/reviewer identity, ledger and wallet internals.

## Authorization Layers

1. Conditional registration hides private capabilities from unlinked requests.
2. Executor uses trusted server context and revalidates link + active, email-verified User at call time.
3. Domain services include the trusted owner ID in the database query itself and return `NOT_FOUND` for other-owned identifiers.

No private write tools were added.

## Privacy

PSID, linked userId, raw tokens, link URLs, prompts, tool arguments, and private result payloads are not logged. Audit logs contain actor/conversation record IDs but no PSID or token. Context and summaries omit auth claims and are never authoritative. Website connection listing does not expose PSID or Page ID.

Message retention cleanup is deliberately not implemented until an approved retention policy exists.

## Feature Flags

All new flags default to false:

```dotenv
MESSENGER_CONVERSATION_MEMORY_ENABLED=false
MESSENGER_ACCOUNT_LINKING_ENABLED=false
MESSENGER_PRIVATE_TOOLS_ENABLED=false
```

Existing `MESSENGER_AI_ENABLED` and `MESSENGER_AI_TOOLS_ENABLED` must also be enabled for AI/tool behavior. Persistence and MID dedupe remain the safety source regardless of memory flag; the memory flag controls history/summary injection.

## Environment

```dotenv
MESSENGER_CONTEXT_RECENT_MESSAGES=8
MESSENGER_CONTEXT_MAX_CHARS=8000
MESSENGER_SUMMARY_TRIGGER_MESSAGES=12
MESSENGER_LINK_TOKEN_TTL_MINUTES=15
MESSENGER_LINK_TOKEN_RATE_LIMIT=3
```

`FRONTEND_URL` supplies the link origin. No secret or real token is documented. `.env.example`, local `.env`, and local `.env.development` were synchronized; the two local files remain git-ignored.

## Tests

- Persistent unique-constraint dedupe behavior.
- Conditional tool registration and unlinked runtime rejection.
- Revalidation after revoke/block-like identity loss.
- Model-supplied userId rejection.
- Owner-filtered order predicate and non-enumerating `NOT_FOUND` contract.
- Token entropy/hash-only storage, prior-token revocation, guarded single use.
- Account-link signal cannot accept PSID/identity.
- Context ordering/budget and multi-turn Responses input.
- Existing webhook raw signature/fast ACK/Send API behavior.
- Existing AI tool loop, RAG, timeout/fallback, and prompt boundaries.

Validation commands used: `prisma format`, `prisma validate`, `prisma generate`, backend build, frontend `tsc --noEmit`, targeted Jest, full backend unit suite, and `git diff --check`.

## Manual Test

1. Configure a non-production test database and apply `20260911170000_add_messenger_memory_account_linking`.
2. Configure Meta/OpenAI secrets and `FRONTEND_URL`; keep the test reply flag false.
3. Enable AI, AI tools, memory, account linking, then private tools in a test deployment.
4. As an unlinked Messenger user, ask for the latest order. Confirm the bot sends a short-lived CodeMarket link and no private result.
5. Open the link, login, verify explicit account/permission copy, and confirm.
6. Return to Messenger and test order list/status, payment status, and refund status using owned identifiers.
7. Try a known identifier owned by another test account; response must be indistinguishable from missing.
8. Replay and concurrently submit the same link; exactly one confirmation may succeed.
9. Request a new link and verify the older pending link fails.
10. Unlink at `/dashboard/settings/messenger`, then ask the same private question; private tools must disappear and a new link must be required.
11. Confirm inbound/outbound rows, delivery transitions, summary revisions, and duplicate MID suppression in the test DB without inspecting/logging raw tokens.

## Known Limitations

- Webhook ACK still precedes in-process `setImmediate` work; there is no durable async queue, so a crash after ACK and before persistence/processing can lose that turn.
- Summary generation is best-effort after reply delivery and has no background retry queue.
- Cross-instance turn ordering is not serialized, though message dedupe and summary writes are race-safe.
- Message/token retention cleanup awaits an approved retention policy.
- Account management UI is intentionally minimal.
- Google login continuation uses same-tab session storage; clearing browser session data during OAuth requires requesting a new link.
- No full human handoff/admin inbox and no private write actions exist in Phase 5.

## Phase 6 Readiness

Phase 6 can extend `MessengerConversation.status` with human-handoff states, use `MessengerMessage` as the inbox timeline, and notify staff through the existing notification infrastructure. A durable job/outbox worker should replace `setImmediate`; admin controls can pause AI without changing identity/link tables. Write actions, if ever added, require a separate confirmation/idempotency design and must not reuse the read-tool authorization alone.
