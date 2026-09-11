# Messenger Phase 1

## Status

Completed in the NestJS backend. Phase 1 receives and verifies Meta Messenger webhooks and can optionally send one fixed test response. It does not include AI, RAG, account linking, conversation persistence, or frontend changes.

## Architecture

Facebook Page
→ Meta Messenger
→ `POST /api/webhooks/meta/messenger`
→ `MessengerController`
→ `MessengerService`
→ Meta Send API

The controller verifies the `X-Hub-Signature-256` against the exact raw request bytes, extracts supported events, schedules processing with `setImmediate`, and immediately returns HTTP 200. A Send API failure is handled independently and does not turn a valid webhook delivery into a 500 response.

## Public Webhook URL

The application has the global prefix `/api`. The repository's documented production backend is `https://api.phodev.xyz`, so the Meta callback URL is:

```text
https://api.phodev.xyz/api/webhooks/meta/messenger
```

For a different deployment, replace only the origin:

```text
https://<BACKEND_DOMAIN>/api/webhooks/meta/messenger
```

The callback must be publicly reachable over HTTPS.

## Required ENV

```dotenv
META_APP_SECRET=
META_WEBHOOK_VERIFY_TOKEN=
META_PAGE_ACCESS_TOKEN=
META_PAGE_ID=
META_GRAPH_API_VERSION=v26.0
META_MESSENGER_TEST_REPLY_ENABLED=false
```

- `META_APP_SECRET`: Meta App Secret; required to authenticate POST deliveries.
- `META_WEBHOOK_VERIFY_TOKEN`: a private random value chosen by the operator; required for Meta's GET verification.
- `META_PAGE_ACCESS_TOKEN`: Page Access Token; required only for sending. The backend, GET verification, and POST receiving continue to work when it is absent.
- `META_PAGE_ID`: expected recipient Page ID. When set, deliveries for another Page and messages sent by this Page are ignored.
- `META_GRAPH_API_VERSION`: version used in the Send API URL. `v26.0` was the current Graph API version when Phase 1 was implemented (2026-09-11); review Meta's official [Graph API changelog](https://developers.facebook.com/docs/graph-api/changelog/) before a future upgrade.
- `META_MESSENGER_TEST_REPLY_ENABLED`: set to `true` only for the Phase 1 end-to-end test. It defaults to disabled unless its value is exactly `true` (case-insensitive).

Do not put real values in `.env.example`, frontend environment variables, browser code, screenshots, or support messages.

## Meta Dashboard Setup

In the Meta App Dashboard:

1. Add/configure the Messenger product and select **Webhooks**.
2. Enter Callback URL `https://api.phodev.xyz/api/webhooks/meta/messenger` (or the equivalent HTTPS backend origin for the deployment).
3. Enter the exact same private value stored in backend `META_WEBHOOK_VERIFY_TOKEN` as **Verify Token**.
4. Complete verification.
5. Connect/subscribe the Facebook Page to the app and subscribe to the `messages` webhook field needed for Phase 1.
6. Generate the Page Access Token for that Page.
7. Set backend `META_PAGE_ACCESS_TOKEN` and `META_PAGE_ID`, then restart/redeploy the backend.
8. Temporarily set `META_MESSENGER_TEST_REPLY_ENABLED=true`, send `hello` to the Page, verify the fixed response, and return the flag to `false` if automatic replies are not wanted in production.

The Meta App Secret must match `META_APP_SECRET`; otherwise signed POST deliveries are rejected.

## Supported events

- Multiple `entry` records in one POST.
- Multiple `messaging` records per entry.
- Inbound text messages containing sender PSID, recipient Page ID, MID, text, and optional timestamp.
- Exact test trigger `hello` after trimming and case normalization.
- Fixed response: `CodeMarket đã nhận được tin nhắn của bạn.`

## Ignored events

The service safely ignores echo messages, Page-originated messages, events addressed to a different configured Page, attachments without text, delivery receipts, read receipts, postbacks, reactions, and unknown/unsupported event shapes. It does not log the full webhook payload.

## Security

- GET verify tokens are compared through fixed-length SHA-256 digests with `timingSafeEqual`.
- POST requests require `X-Hub-Signature-256: sha256=<hex>` and are checked with HMAC SHA-256 over Nest's raw request body plus `timingSafeEqual`.
- Missing or invalid signatures receive a safe rejection without exposing secrets.
- Request logging and exception paths redact `hub.verify_token` and `access_token` query values.
- The Page token is sent in the `Authorization: Bearer` header, not returned to clients or included in logs.
- The public route intentionally has no JWT guard; Meta authentication is the webhook signature.
- The webhook remains available during maintenance and skips the generic IP rate limiter so legitimate Meta batches/retries are not blocked.
- Meta Send API calls have a five-second timeout and no automatic retry loop.

## Verification steps

Local automated verification:

```text
npx tsc --noEmit --incremental false
npx jest --config jest.unit.config.js --runInBand test/unit/messenger-webhook.spec.ts
npm run test:unit
npm run build
```

The Messenger test opens a real Nest HTTP listener with `rawBody: true`, signs the exact bytes (including whitespace), and covers valid/invalid GET verification, valid/invalid POST signatures, malformed input, event parsing, multiple entries/events, echo and unsupported events, no Page token, Send API errors, and MID dedupe.

Manual end-to-end verification after deployment:

1. Confirm Meta accepts the callback URL and verify token.
2. Set the App Secret, Page ID, Page Access Token, Graph version, and enable the test reply.
3. Send `hello` as a user to the connected Page.
4. Confirm exactly one fixed response appears.
5. Disable the test reply flag when finished.

## Known limitations

- MID dedupe is an in-memory five-minute TTL map. It prevents duplicate replies within one process, but is not shared across instances and is lost on restart.
- Dispatch is in-process and best-effort; there is no durable queue or persistent Messenger message table in Phase 1.
- A transient send failure is logged safely and is not automatically retried.
- Only text and the fixed test response are handled. Other event types are intentionally ignored.
- App/Page setup, permissions, token lifecycle, and production HTTPS remain operator-managed in Meta/hosting dashboards.

## Phase 2 readiness

Phase 2 can attach AI or another message handler at the internal processing boundary in `MessengerService.processMessages`, reuse normalized `MessengerTextMessage` values, and reuse `sendTextMessage(psid, text)`. Before horizontally scaling or performing durable AI work, replace the in-memory MID map and `setImmediate` dispatch with persistent idempotency and a durable job queue. No Product, Order, Payment, user-linking, or AI behavior is coupled to the Phase 1 controller.
