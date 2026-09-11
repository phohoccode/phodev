# Messenger Phase 6 — Human Handoff + Admin Control

## Status

Implemented on `feat/messenger-integration`. The feature remains opt-in through `MESSENGER_HUMAN_HANDOFF_ENABLED` and `MESSENGER_ADMIN_REPLY_ENABLED`.

## Architecture

```text
Meta webhook -> persist inbound/MID dedupe -> centralized state gate
                                            |-> AI_ACTIVE -> Luna -> pre-send state recheck -> Meta
                                            `-> HUMAN_REQUIRED/HUMAN_ACTIVE/PAUSED -> AI silent

Admin UI -> admin-only API -> row-locked transition -> admin outbound PENDING -> state recheck -> Meta -> SENT/FAILED
```

`MessengerConversation` in MySQL is the status source of truth. The webhook ACK remains synchronous and fast; processing still starts through the existing asynchronous dispatch.

## Conversation State Machine

- `AI_ACTIVE -> HUMAN_REQUIRED`: `request_human_support` succeeds.
- `HUMAN_REQUIRED -> HUMAN_ACTIVE`: one admin claims the row.
- `AI_ACTIVE | PAUSED -> HUMAN_ACTIVE`: proactive admin takeover.
- `HUMAN_ACTIVE -> AI_ACTIVE`: assigned admin returns control to AI.
- `AI_ACTIVE | HUMAN_REQUIRED | HUMAN_ACTIVE -> PAUSED`: admin pauses the conversation.
- `PAUSED -> AI_ACTIVE`: admin resumes; it does not replay old inbound messages.
- Any non-closed state may be closed by an authorized admin.
- `CLOSED -> AI_ACTIVE`: the next new customer message reopens the conversation.

Transitions are explicit service methods; there is no generic status mutation endpoint. Assignment is preserved for audit on pause/close and cleared when returning/resuming/reopening to AI.

## AI Eligibility

`MessengerHandoffService.canAiRespond()` centralizes the gate:

1. `MESSENGER_AI_ENABLED` must be true.
2. maintenance must not be active.
3. persistent Page settings must have `aiEnabled=true` and `paused=false` (missing settings use the safe enabled/default state).
4. conversation status must be `AI_ACTIVE`.

The gate is checked before calling Luna, before creating an AI outbound message, and again immediately before calling Meta.

## Handoff Triggers

The Phase 6 system prompt instructs Luna to hand off explicit human requests and sensitive/manual cases including payment, refund, disputes, suspected fraud/loss, account problems, serious complaints, unsupported high-risk requests and manual-review tool results. It does not invent a numeric confidence score.

## `request_human_support`

The tool accepts only:

```json
{
  "reason": "CUSTOMER_REQUEST | PAYMENT_ISSUE | REFUND_ISSUE | DISPUTE | ACCOUNT_ISSUE | PRODUCT_ISSUE | AI_UNCERTAIN | ABUSE_OR_ESCALATION | OTHER",
  "summary": "optional, at most 1000 characters"
}
```

Unknown fields are rejected. The model cannot choose a conversation, user, Page or admin. Trusted `conversationId` comes from server context. A repeated call while already `HUMAN_REQUIRED` is idempotent.

## Handoff Summary

`handoffSummary` stores bounded, admin-facing context. The prompt prohibits secrets, tokens, raw PSID, hidden reasoning and raw private payloads. The durable notification includes only conversation ID, whitelisted reason, summary and handoff version.

## Admin Assignment

Claim and takeover use `SELECT ... FOR UPDATE` in a short Prisma transaction. A second claimant receives `409 Conflict`; assignments are never silently stolen. Only the assigned admin can reply or return an active human conversation to AI. The project has one `admin` role, so Phase 6 intentionally does not invent granular RBAC or super-admin reassignment.

## Claim Concurrency

The conversation row is locked before status/assignment are read and updated. The lock covers only database reads, writes and audit creation. Meta, OpenAI and notification delivery are never called inside the transaction.

## Admin Reply Flow

`POST /api/admin/messenger/conversations/:id/messages` validates admin auth, a 2000-character plain-text limit and UUID `clientMessageId`.

1. Lock conversation row.
2. Return an existing message for the same `(conversationId, clientMessageId)` without re-sending.
3. Require `HUMAN_ACTIVE` and matching `assignedAdminId`.
4. Persist sender `ADMIN`, status `PENDING`.
5. Re-check state, assignment and pending message immediately before Meta send.
6. Mark `SENT` with Meta MID or `FAILED`; record an audit event.

Admin reply never invokes Luna. Meta echo events remain ignored by the existing parser.

## AI Suppression

- `HUMAN_REQUIRED`: AI off; inbound messages remain persisted.
- `HUMAN_ACTIVE`: AI off; inbound messages remain persisted.
- `PAUSED`: AI off; inbound messages remain persisted.
- `CLOSED`: no processing; the next inbound atomically reopens to `AI_ACTIVE`.
- `AI_ACTIVE`: eligible only if global/Page/maintenance gates also pass.

The first successful handoff sends one fixed `SYSTEM` confirmation: “Yêu cầu của bạn đã được chuyển tới nhân viên hỗ trợ. Vui lòng chờ phản hồi.” Further inbound messages do not repeat it.

## Race Protection

The AI-vs-admin race is handled by a database status re-read immediately before Meta send. If claim, takeover, pause or close changed the state after Luna started, the generated reply is discarded and the local pending outbound is marked failed instead of being sent. Admin sends similarly re-check `HUMAN_ACTIVE`, assignment and `PENDING` status immediately before Meta.

## Return to AI

Only the assigned admin can return `HUMAN_ACTIVE -> AI_ACTIVE`. Assignment is cleared, `humanEndedAt` is recorded and stale handoff summary is removed. AI waits for the next customer message; no historical message is replayed.

## Pause

### Conversation-level

Paused conversations persist inbound messages and do not run AI. Admin reply is disabled because reply requires `HUMAN_ACTIVE`; an admin can take over a paused conversation or resume it to `AI_ACTIVE`.

### Page-level

`MessengerPageSetting` persists Page pause state, reason, updater and timestamp. Page pause does not disable webhook ingestion or manual admin sends.

### Global kill switch

`MESSENGER_AI_ENABLED` remains the highest-priority operational switch.

## Admin APIs

- `GET /api/admin/messenger/conversations`
- `GET /api/admin/messenger/conversations/:id`
- `POST /api/admin/messenger/conversations/:id/claim`
- `POST /api/admin/messenger/conversations/:id/take-over`
- `POST /api/admin/messenger/conversations/:id/messages`
- `POST /api/admin/messenger/conversations/:id/return-to-ai`
- `POST /api/admin/messenger/conversations/:id/pause`
- `POST /api/admin/messenger/conversations/:id/resume`
- `POST /api/admin/messenger/conversations/:id/close`
- `GET /api/admin/messenger/pages`
- `PATCH /api/admin/messenger/pages/:pageId`

All routes require JWT authentication and `admin` role. List results are page-paginated; detail messages use a stable `(createdAt,id)` cursor.

## Admin UI

`/admin/messenger` provides a responsive list/detail inbox with status filter/search, masked unlinked customer label, linked-user safe display, handoff reason/summary, assignment, message delivery status, claim/takeover, reply, return-to-AI, conversation pause/resume/close and Page pause. Impactful operations reuse `ConfirmDialog`. It polls every ten seconds because no new Messenger-specific realtime transport was introduced.

## Notification Integration

The existing `AdminNotificationService` and durable `AdminNotificationDelivery` worker are reused. Event type is `MESSENGER_HUMAN_SUPPORT_REQUIRED`. Dedupe key is `messenger-handoff:{conversationId}:{handoffVersion}`. Enqueue runs after the state transaction; notification failure cannot roll back handoff.

## Actionable Badge

`GET /api/admin/action-counts` includes `messengerConversationsActionable`, defined as the count of `HUMAN_REQUIRED` conversations. The existing sidebar provider polls and displays this count for `/admin/messenger`.

## Message Idempotency

- Inbound: existing unique `(pageId, messengerMessageId)`.
- Admin outbound: unique `(conversationId, clientMessageId)`.
- Handoff notification: unique durable notification idempotency key per handoff version.
- Meta echo: ignored before persistence/AI processing.

## Audit Log

Audit actions cover handoff request, claim, takeover, queued/sent/failed admin reply, return to AI, conversation pause/resume/close, automatic reopen, and Page pause/resume. Audit metadata stores identifiers/status/reason only, not full reply text or PSID.

## Database Changes

- Expanded `MessengerConversationStatus` to five explicit states.
- Added `MessengerHandoffReason`.
- Added assignment, handoff cycle/summary/reason and support timing fields.
- Added `ADMIN` message sender and nullable `clientMessageId`.
- Added persistent `MessengerPageSetting`.
- Added indexes for state queues, assignment, Page filtering and admin-send idempotency.
- Migration: `20260911233000_add_messenger_human_handoff` safely maps legacy `ACTIVE` rows to `AI_ACTIVE` before removing the legacy enum value.

## Feature Flags

- `MESSENGER_AI_ENABLED`
- `MESSENGER_HUMAN_HANDOFF_ENABLED`
- `MESSENGER_ADMIN_REPLY_ENABLED`

All default to false in the example/local synced environment files. Page and conversation state remain database-backed.

## Security

- Admin authorization is server-side; AI never decides permissions.
- Tool arguments cannot set trusted IDs or arbitrary status.
- Ownership/state are revalidated before manual send.
- Unlinked customers display a masked conversation-derived label, never raw PSID.
- Chat content is rendered as escaped plain React text; no raw HTML/Markdown.
- External calls are outside database transactions.
- API list/detail never expose tokens, prompts or raw tool payloads.

## Tests

`messenger-phase6.spec.ts` covers state transition, duplicate handoff notification suppression, serialized claim conflict, AI suppression states, Page/global gates, pre-send admin authorization, tool argument rejection and AI-vs-takeover suppression. Existing Phase 1–5 suites remain part of full unit regression.

## Manual Test

1. Enable all Messenger feature flags in a non-production environment and apply the migration.
2. Send “Cho tôi gặp nhân viên”; verify one confirmation, `HUMAN_REQUIRED`, one durable notification and no later AI reply.
3. Claim in `/admin/messenger`; verify `HUMAN_ACTIVE` and assignment.
4. Send another customer message; verify persistence and no Luna/AI outbound.
5. Reply as assigned admin; verify exact Meta text and `SENT` (or visible `FAILED`).
6. Return to AI; send a new question and verify AI resumes without replaying old messages.
7. Start a slow AI response then take over; verify no AI message reaches Meta.
8. Pause the Page; verify all inbound messages persist and AI stays silent.

## Known Limitations

- Single configured Meta Page access token; Page settings support multiple Page IDs but token routing does not yet.
- Polling UI; no Messenger-specific WebSocket/SSE push.
- Text-only manual replies and text-only AI handling.
- No force reassignment, admin notes, working-hours routing, SLA engine or escalation tiers.
- A process crash after Meta accepts a request but before the database marks it sent remains an external exactly-once limitation; retries with the same client ID never auto-send again.
- No durable AI queue/multi-instance recovery in this phase.

## Phase 7 Readiness

Phase 7 can add a durable Messenger processing/outbound queue, multi-instance leases/recovery, per-Page token routing, operational dashboards/alerts, load tests, SLA metrics/routing and richer attachment support without changing the Phase 6 authorization/state-machine boundary.
