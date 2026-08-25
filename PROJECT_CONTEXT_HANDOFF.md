# CodeMarket / PHODEV.STORE — Project Context

> Source-verified snapshot: 2026-08-25 (Asia/Saigon), at `db90644` on branch `feat/r2-cleanup-lifecycle`.
>
> This is the primary AI handoff document. Source code, Prisma schema/migrations, and current configuration always win if they conflict with this document. This snapshot does **not** prove that migrations, external providers, or environment configuration have been deployed in production.

## 1. Project Overview

PHODEV.STORE (repository name: CodeMarket) is a Vietnamese marketplace for downloadable developer products: source code, templates, UI kits, plugins, and scripts.

The repository contains two independent npm applications, not a root npm workspace:

- `codemarket-backend/`: NestJS REST API plus Socket.IO chat, Prisma, and MySQL.
- `codemarket-frontend/`: Next.js App Router frontend.

Primary actors:

- Buyer (`user`): browse, cart, checkout, pay, download, review, report, dispute, request refunds, and chat.
- Seller (`seller`): maintains a seller profile, products/assets/coupons, orders, wallet, payouts, disputes, and chat.
- Admin (`admin`): moderation, seller approval, product/report/refund/payout/dispute/chat actions, audit logs, announcements, and maintenance operations.

## 2. Current Technology Stack

| Area | Current implementation |
| --- | --- |
| Backend | NestJS 10, TypeScript, Express adapter, Socket.IO, Swagger |
| Database | MySQL through Prisma 6.1; direct `mysql://` connection, no Prisma Accelerate/Data Proxy |
| Storage | Cloudflare R2 via AWS SDK S3-compatible client; separate public-image and private-file buckets |
| Frontend | Next.js 15.1 App Router, React 19, TypeScript, Tailwind CSS 3 |
| UI style | Neo Brutalism: black borders, offset shadows, high-contrast `acid`/`punch`/`cyber`/`grass` tokens, Plus Jakarta Sans |
| Payments | payOS plus authenticated mock payment support; other enum values are not provider integrations |
| Email | Nodemailer; durable Admin-delivery queue in MySQL; other seller mail remains direct/best-effort |
| Tests | Jest MySQL integration tests under `codemarket-backend/test/integration/` |

## 3. Repository Structure

```text
PROJECT_CONTEXT_HANDOFF.md        Primary AI context (this file)
README.md                         Original project overview; incomplete for newer subsystems
codemarket-backend/
  prisma/schema.prisma            Authoritative data model
  prisma/migrations/              Ordered MySQL migrations
  src/                            Nest modules, controllers, services, guards, workers
  test/integration/               Guarded MySQL integration suites
  scripts/audit-r2-orphans.ts     Manual R2 orphan audit/cleanup CLI
codemarket-frontend/
  app/                            Next App Router routes/layouts/boundaries
  components/                     Client UI and shared primitives
  lib/                            API clients, server fetch helpers, mappings, utilities
  types/                          Frontend contracts
```

There is no Dockerfile, Compose file, CI workflow, infrastructure-as-code, Redis configuration, or external queue broker in the tracked repository.

## 4. Backend Architecture

- `AppModule` loads `.env` explicitly, registers all domain modules, global throttling (120 requests/minute), then global `MaintenanceGuard`.
- `main.ts` sets the `/api` global prefix, Helmet, CORS allow-list, JSON/urlencoded size limits, cookies parser, validation (`whitelist`, `forbidNonWhitelisted`, `transform`), common HTTP exception formatting, static legacy image serving, Swagger at `/api/docs`, and graceful shutdown hooks.
- Controllers use explicit `JwtAuthGuard`, `RolesGuard`, and where relevant `SellerApprovalGuard`; authentication is not a global guard.
- The global maintenance guard is evaluated before controller guards. Its Admin/critical-route bypass only skips maintenance policy; normal JWT and role authorization still execute.
- Request logging, localized user-facing error formatting, audit records, and DTO validation are shared concerns.

Important backend module groups:

- Identity: `auth`, `users`, `roles`, `seller`/`seller-approval`.
- Commerce: `products`, `cart`, `coupons`, `orders`, `payments`, `downloads`, `reviews`.
- Financial: `refunds`, `wallet`.
- Moderation: `reports`, `disputes`, `chat`, `admin`, `announcements`.
- Operations: `maintenance`, `health`, `notifications`, `storage`.

## 5. Frontend Architecture

- Next App Router with route groups `(public)` and `(auth)`, plus private buyer dashboard, seller center, Admin, cart/checkout, messages, and maintenance routes.
- Public marketplace data is server-first through `lib/server/public-marketplace.ts`. Requests are `no-store`; an actual `503` with `MAINTENANCE_MODE` and `HARD` redirects to `/maintenance`, while unrelated failures remain normal errors.
- Interactive filters, catalog state, galleries, forms, dialogs, uploads, checkout polling, chat, and private pages remain client components.
- Root `ApplicationShell` mounts `AuthProvider`, Socket.IO provider, header/footer, announcements, and maintenance banner except on `/maintenance`.
- `middleware.ts` performs navigation UX checks from cookies/JWT payload and consults `/system/status` only for active `HARD` maintenance. It excludes Next static/image assets and adds no-index headers to private/auth/maintenance routes. Backend remains the security boundary.
- `next.config.ts` has `reactStrictMode: false`; allowed image sources include backend legacy uploads and configured R2 public images.
- Shared UI lives in `components/ui/`, including reusable Neo Brutalism button, dialog, confirm dialog, toast, image viewer/loading image, and `Switch`.
- Status labels are centralized where domain-specific mappings exist: product/order/payment mappings, seller status mappings, maintenance labels, dispute labels, and refund labels. Do not render raw backend enums in UI.

## 6. Database & Prisma

`prisma/schema.prisma` uses `prisma-client-js` and MySQL. Important enums include:

- Roles/statuses: `RoleName`, `UserStatus`, `SellerStatus`, `ProductStatus` (including `admin_hidden`).
- Commerce: order/payment/review, product coupon/redemption, product report, dispute, chat, payout, and seller-transaction enums.
- Financial: `RefundStatus`, `RefundSource`, `RefundWalletStatus`, `RefundMethod`.
- Operations: `AdminNotificationDeliveryStatus`, `MaintenanceMode` (`OFF`, `HARD`, `READ_ONLY`, `PARTIAL`) and `MaintenanceScope`.

Important persistence relationships and constraints:

- User has one cart and optionally one seller profile; seller profile has wallet/payout method/products.
- Cart has one item per product (`@@unique([cartId, productId])`).
- Checkout has a nullable but unique per-user idempotency key (`@@unique([userId, checkoutKey])`).
- One coupon code is unique per product; one coupon redemption belongs to an order item; per-user coupon usage stores reserved and used counters.
- One buyer may open one dispute per order item; one refund may exist per order item. Refund links order/payment/buyer/seller, optional dispute, source sale transaction, and refund ledger transaction.
- One buyer/seller/product tuple maps to one conversation. Message cursor and conversation indexes support deterministic chat pagination.
- `SellerTransaction` has a uniqueness rule for a seller/order item/type and an index for automatic release (`type`, `status`, `availableAt`).
- `AdminNotificationDelivery` has unique idempotency key plus worker claim/retry indexes.
- Maintenance state is one keyed `MaintenanceSetting` row.

Soft-delete is used for users, seller profiles, products, orders, reviews, coupons, and product files. Do not convert soft-delete into physical storage/history deletion without an explicit retention design.

Architecturally significant migrations through this snapshot:

- `20260815100000_add_product_coupons`: coupons, order/cart snapshots, reservations and usage counters.
- `20260820100000_add_checkout_idempotency`: per-user checkout idempotency.
- `20260822210000_async_admin_notification_delivery`: durable notification delivery state.
- `20260822220000_add_admin_hidden_product_status`: moderation lock status.
- `20260823010000_advanced_maintenance_modes`: scheduled hard/read-only/partial maintenance configuration.
- `20260823020000_add_seller_transaction_release_index`: worker scan index.
- `20260823030000_add_refund_workflow` and `20260823040000_add_manual_refund_destination`: refund lifecycle and manual destination fields.
- `20260823050000_add_coupon_redemption_expiry_index`: expired-reservation query index.

## 7. Authentication & Authorization

- Credentials registration/login, email verification/resend, password reset, refresh tokens, logout, password change, `/auth/me`, and Google OAuth are implemented.
- JWT strategy verifies current user existence/status; blocked or deleted accounts are not treated as valid sessions.
- Access and refresh tokens are placed in cookies; role data is also used by frontend middleware only for routing UX.
- Backend authorization uses authenticated request identity plus explicit roles/ownership checks. Never trust URL prefixes, browser role values, query parameters, or headers as authorization.
- Admin controllers use `JwtAuthGuard` + `RolesGuard` + `@Roles(admin)`.
- Seller business controllers use `SellerApprovalGuard`. It allows Admin, but non-Admin sellers must have a seller profile with `approved` status.

## 8. Seller System

- `POST /api/seller/become` creates/updates the seller profile and promotes the current user to seller; initial seller status is `pending`.
- Admin seller status updates support approval workflow states: `pending`, `approved`, `rejected`, `suspended`.
- `SellerApprovalGuard` is the backend enforcement point. Profile read/update/avatar and becoming seller are explicitly allowed before approval; products, wallet/payouts, seller orders, coupons, and seller chat actions require approved status.
- Frontend `SellerLayoutShell` hides business navigation and renders one `SellerApprovalNotice` for non-approved sellers. `/seller/profile` remains available to them; other seller content is not rendered by the layout.
- Seller profile/avatar fields include public avatar URL plus R2 bucket/key metadata for safe replacement cleanup.

Known UX detail: `SellerLayoutShell` and `/seller/profile` each call `sellerApi.getProfile()` independently. This is a duplicate read, not a duplicate approval notice or an authorization bypass.

## 9. Product System

- Product statuses: `draft` → `pending` → `approved`; seller hide/show uses `hidden`/resubmission flow. `admin_hidden` is a moderation lock and sellers cannot resubmit it until Admin restores the product.
- Public catalog/detail reads expose only non-deleted `approved` products.
- Seller-created products require a supported private source archive (`.zip`/`.rar`) to submit. Images are public R2 objects.
- Product price limits and upload limits come from backend environment configuration; frontend mirrors limits for UX only.
- Product reports can move a product to `admin_hidden`; product-report incidents aggregate active reports per product and drive Admin notification cooldown/escalation.
- Product images have DB metadata, thumbnail/order fields, and explicit reorder/delete operations. Deleting an image deletes its DB row first, then performs best-effort R2 cleanup.

### Product source invariant

Exactly one active `ProductFile` is maintained per product by service transactions that lock the product row (`FOR UPDATE`). Source upload/replacement is:

```text
upload new R2 object
→ lock product + persist new active file / deactivate old active rows in MySQL transaction
→ commit
→ best-effort delete old R2 object(s)
```

If upload or DB persistence fails, newly uploaded object(s) are compensating-cleaned. Old sources are never deleted before a replacement is committed.

## 10. Coupons

- Coupons are product-scoped, normalized, and unique per product/code.
- Supported types: fixed and percent; validation covers activation window, usage/per-user limits, min order amount, percent max discount, and price safety.
- `isPublic` controls buyer-facing discovery, not whether an authorized checkout can validate a private code.
- Checkout snapshots coupon ID/code/type/value/discount per order item.
- Reservation/consumption/release/expiry use coupon counters, per-user usage rows, row locks/conditional updates, and idempotent order-item redemption records.
- Expired reservations are periodically cleaned during coupon/checkout flows; paid orders reconcile redemptions to avoid silently consuming an expired reservation.

## 11. Orders, Checkout, Payments, and Downloads

- Cart is server-side and contains a product once; cart item price/coupon must be revalidated at checkout.
- `OrdersService.createFromCart` uses a checkout idempotency key, read-committed transaction, conflict/deadlock retry, product availability recheck, coupon reservation, and order snapshots. The same compatible key returns the existing order.
- Payment rows have provider/integration metadata and intent keys. payOS payment-link creation coordinates database intent claiming with provider creation; webhook verification goes through `PayosService.verifyWebhook` before settlement.
- Buyer cancellation changes pending order/payment state transactionally and then best-effort cancels a payOS link. A late provider payment after cancellation is reconciled as a paid order with a late-payment refund workflow rather than leaving money unaccounted.
- `POST /api/payments/payos/webhook` is allowed during maintenance but still verifies provider data. Checkout/payment creation remains blocked in hard maintenance.
- Authenticated mock payment exists and can settle orders; it is not source-gated to development.
- Downloads require a paid order owned by the buyer and stream a private R2 source through the backend. The current implementation resolves the product's **current active** source file, not a source version frozen onto `OrderItem`.

## 12. Refund and Cancellation Workflow

- Refund requests are first-class persistent records, one per order item, with idempotency key and lifecycle `REQUESTED → APPROVED → COMPLETED` or `REJECTED`/`FAILED`.
- Buyer refund requests require eligible paid purchase ownership. Admin lists/details/approve/reject/complete endpoints are role-protected.
- Manual-bank destination is stored separately from provider status and supports bank code/name/account fields. Frontend maps refund/provider/wallet enums to Vietnamese labels rather than raw codes.
- Refund processing coordinates refund status with seller sale transaction and wallet balances. Seller funds can be held, reversed, restored after rejection, or marked manual reconciliation required; linked ledger rows and audit logs preserve traceability.
- Disputes can be linked to a refund; an unresolved refund prevents incompatible dispute resolution transitions.
- Refund/cancel/payments use MySQL transactions and `FOR UPDATE` locks around order item, seller transaction, and wallet state. Network payOS calls and seller email notifications are outside committed financial transactions.

## 13. Seller Transactions, Wallet, and Payout

- Paid order items create idempotent seller sale transactions and wallet balances.
- Sale funds start `pending` with an `availableAt` derived from `SELLER_TRANSACTION_HOLD_DAYS` (default 7). Open dispute/refund moves or retains funds in `held`; safe release moves funds to `available`.
- `SellerTransactionReleaseWorker` is an in-process polling worker. It scans eligible pending sales, uses wallet/order-item/transaction locks, and skips/holds those with active dispute or refund.
- Admin can manually release or hold sale transactions. Automatic and manual releases write audit logs.
- Sellers maintain one payout method and request fixed allowed payout amounts subject to available balance, idempotency key, and Vietnam-calendar-day limit. Admin approves/rejects/marks payouts paid.
- Seller payout-paid email is direct best-effort after the business mutation, not part of the durable Admin notification queue.

## 14. Disputes

- Buyer can open one dispute per purchased order item. Buyer, seller, and Admin have scoped list/detail/comment endpoints; authorization is checked against dispute ownership/role.
- Statuses are `open`, `in_review`, `resolved`, and `rejected`; closed disputes reject new comments.
- Opening a dispute can hold the related seller sale transaction. Admin resolution may interact with an existing refund rather than bypassing the financial lifecycle.
- Dispute creation and comments accept validated attachments. Attachment metadata is JSON on `DisputeComment`; files are private R2 objects and download is streamed only after backend dispute-access checks.
- Attachment upload/DB failures invoke compensating cleanup. The attachment cleanup service uses centralized safe delete and private-key validation.

## 15. Chat System

- A conversation is unique for buyer/seller/product. REST supplies cursor-based lists, conversation snapshot/messages, unread counts, pins, quick replies, send/read/revoke/report actions.
- Socket.IO namespace `/chat` authenticates and serves realtime room/message/read/unread/presence behavior. The frontend socket provider redirects only on explicit HARD-maintenance socket errors.
- Message content validation blocks contact details/external-contact patterns before persistence. Message images are public R2 objects with bucket/key/metadata.
- Sender recall is limited to 10 minutes. Recalled message content/images are hidden in normal serialization.
- Recall image policy: no conversation report → best-effort delete image after DB commit; any conversation report → retain image as moderation evidence. The orphan audit shares this conservative report-retention rule.
- Pinning is transactionally bounded to three messages per conversation. Seller quick replies require approved seller access.

## 16. Storage and Cloudflare R2 Lifecycle

### Authority and buckets

MySQL is the authoritative reference set. R2 is a storage side effect, never the source of ownership truth.

- Public image bucket: product images, seller avatars, chat images.
- Private file bucket: product source archives and dispute attachments.
- `StorageService` wraps `R2StorageDriver` upload, delete, list, and private streaming. R2 object identity is always `bucket + key`, not a filename/basename.

### DB-first lifecycle rules

- New upload + DB failure: compensating cleanup of every object uploaded by that request.
- Replacement: upload new → commit DB reference swap → best-effort cleanup old object.
- Post-commit delete failure: retain authoritative DB state, log `r2_cleanup_failed`; do not roll back business state.
- R2 S3-compatible delete is idempotent from the application perspective.
- Product soft-delete retains images and active source files to preserve restore/history semantics. It does not trigger destructive R2 cleanup.
- Active product source is retained by the orphan scanner; inactive historical `ProductFile` rows are audit records, not live R2 references because downloads resolve the current active version.

### Object-specific behavior

| Object | Current lifecycle |
| --- | --- |
| Product image | Multi-upload compensates on later upload/DB failure. Explicit image delete removes DB row then best-effort R2 object. |
| Product source | Product-row lock enforces one active source. Old source cleanup occurs only after committed replacement. |
| Seller avatar | Upload new, persist profile, then best-effort delete prior key; DB failure cleans new object. |
| Chat image | Send failure cleans uploads; recall deletes only when the conversation has no report. |
| Dispute attachment | Private upload metadata persists in comment; failed persistence cleans uploaded private keys. |

### Orphan audit CLI

`npm run storage:orphan-audit` runs a **dry-run by default**. It lists both buckets, observes a configurable grace period (default 24 hours), reports candidate count/bytes, and never deletes without an explicit flag.

```bash
npm run storage:orphan-audit
npm run storage:orphan-cleanup -- --delete
```

Delete mode re-reads database references before each bounded batch. Reference inventory includes product images, active product files, seller/user avatars, category icons, product demo URLs, non-revoked or reported-chat images, and dispute attachment metadata. Legacy URLs are parsed only when matching configured trusted R2 public origin/prefix. There is no public cleanup endpoint.

## 17. Admin System

Admin routes cover users/roles, seller status, product moderation, categories, orders/manual approval, reviews, product reports, chat reports/conversation locks, audit logs, announcements, payouts, seller transaction release/hold, refunds, and maintenance.

- Product report action counts are exposed for Admin dashboard/navigation action center.
- Product-report incidents aggregate active reports, enforce report cooldown, and escalate for high-risk reasons or threshold count.
- `admin_hidden` is distinct from seller-owned hide/show and must remain an Admin-only moderation transition.
- Admin pages use shared Admin shell, action-count context, status badges, pagination/loading/error/empty-state primitives, and confirm dialogs for destructive/financial actions.

## 18. Maintenance Mode

Persistent maintenance configuration supports scheduled effective state:

- `OFF`: no maintenance block.
- `HARD`: block normal HTTP and non-Admin business traffic with structured `503 MAINTENANCE_MODE`.
- `READ_ONLY`: safe GET/HEAD and explicit read-only exemptions remain available; mutations are blocked.
- `PARTIAL`: only explicitly decorated blocked scopes are blocked (`CHECKOUT`, `CHAT`, `UPLOADS`, `SELLER_OPERATIONS`, `REVIEWS_REPORTS`, `DOWNLOADS`).

Properties:

- MySQL holds configured mode/message/start/end/scopes. Each process has a short in-memory cache (`MAINTENANCE_CACHE_TTL_MS`, default 3 seconds, capped at 10 seconds).
- Admin recovery uses authenticated Admin-only routes; whitelist metadata does not grant authentication or role bypass.
- `/api/system/status`, health endpoints, required auth recovery endpoints, and payOS webhook/status paths have intentional maintenance exceptions. Webhook verification remains active.
- `OPTIONS` passes through for CORS. Guard failures fail open and emit structured maintenance-check logs.
- Socket gateway separately enforces maintenance on realtime events; REST guard alone is not relied on for chat mutations.
- Frontend middleware/SSR/runtime handling only redirects on a structured HARD maintenance error. Generic `503` must remain a generic failure.

## 19. Background Workers

There is no external queue/worker deployment in repository. Workers run in a healthy Nest application process when enabled by environment configuration:

- `AdminNotificationDeliveryWorker`: claims MySQL delivery rows, leases work, retries with backoff, recovers stale processing jobs, and ends in sent/failed/skipped states.
- `SellerTransactionReleaseWorker`: polls eligible pending sale transactions and releases/holds based on time, disputes, and refunds.

Both need at least one live API process with their worker flag enabled. Multiple processes rely on MySQL claim/lock behavior; no Redis coordination exists.

## 20. Notifications

- `AdminNotificationService` persists idempotent notification deliveries before SMTP work. Domain writes for disputes, payout requests, chat reports, and product-report events enqueue/record failures rather than wait on SMTP.
- Product-report notification service aggregates an incident and emits first/escalation notifications with cooldown/threshold policy.
- Recipient validation, SMTP-configured checks, safe action-URL origin validation, metadata bounds, error redaction, retry/lease observability, and idempotency keys are implemented.
- Missing/invalid admin recipient or unavailable SMTP produces a durable skipped/failed delivery outcome according to service policy, not a broken domain transaction.

## 21. Security and Non-Negotiable Invariants

1. Backend authentication/authorization is authoritative; frontend redirects/nav visibility are UX only.
2. MySQL is authoritative for product, entitlement, financial, moderation, and storage references.
3. Do not send arbitrary R2 keys from the client to a delete API. Load authorized business records, then derive bucket/key server-side.
4. Do not delete a replacement source/object before its DB successor is committed.
5. Preserve exactly one active product source. Any change must retain product-row locking and post-commit old-object cleanup.
6. Do not remove active source objects on soft product delete. Downloads currently depend on the product's current active source.
7. Financial transitions need idempotency, row locks/conditional updates, auditability, and no external provider/SMTP call inside the authoritative DB transaction.
8. payOS webhook maintenance bypass must never bypass signature verification or payment idempotency.
9. Coupon reservation/counter transitions must remain atomic and reconcile paid/expired/cancelled orders.
10. Refunds/disputes/seller transactions must not bypass one another's hold/reversal rules.
11. Recalled chat media from a reported conversation is moderation evidence and must be retained.
12. Maintenance bypass is not an authorization bypass; normal user/seller requests remain blocked in HARD mode even when frontend routing is bypassed.

## 22. Transactions and Performance Architecture

- Checkout uses a short interactive MySQL transaction with `ReadCommitted`, max wait 5 seconds, timeout 15 seconds, unique idempotency key, and deadlock/unique-conflict recovery.
- Financial flows lock order item, seller transaction, and wallet rows via `FOR UPDATE` where state coupling requires serialization.
- Product source/image writes lock their product row only for DB state; R2 uploads/deletes are outside the DB transaction.
- Chat has cursor indexes and serializable retry helper for selected concurrency-sensitive operations.
- Admin notification SMTP is outside domain transactions; worker claims are database-backed.
- This architecture reduces known transaction risks; it is not a runtime latency guarantee. Avoid adding sequential network calls or root Prisma client reads inside an existing transaction callback.

## 23. Deployment and Configuration

- Backend directly loads `codemarket-backend/.env`; `.env.development` is a synchronized local reference but is not auto-selected by `AppModule`.
- Backend `.env.example` documents MySQL, CORS/origin, auth/OAuth, SMTP/Admin notifications, R2, upload limits, coupon reservation, maintenance, seller release, and payOS configuration. Do not commit credentials.
- Frontend uses public `NEXT_PUBLIC_*` values for API/site/R2-image origin and mirrored UX limits.
- Backend integration tests require `TEST_DATABASE_URL` whose MySQL database name ends in `_test`; preparation refuses another name, creates the test database if needed, and runs `prisma migrate deploy` only against that test target.
- Required provider configuration is environment-specific and unverified by source: MySQL, R2, SMTP, Google OAuth, and payOS.

## 24. Current Known Issues / Technical Debt

- `codemarket-backend/docs/api-endpoints.md` and parts of `README.md` are stale relative to controllers/R2/refunds/maintenance; prefer source.
- Frontend `npm run lint` invokes deprecated/interactive `next lint`; backend lint and format scripts mutate files (`--fix`/`--write`). There is no non-mutating, repository-wide lint command wired in package scripts.
- Product downloads use the current active source, not a source version snapshot from order time. This is an intentional current policy and limits version-specific historical delivery.
- R2 lifecycle cleanup is best-effort and has no persistent cleanup-job table/retry worker. The manual orphan scanner is the recovery mechanism; it loads reference sets into memory and must be reviewed before explicit delete mode.
- File uploads are buffered by Nest interceptors and do not show malware/archive-content scanning in source.
- Mock payment is authenticated but not source-gated to non-production environments.
- Enum includes `vnpay`, `momo`, and `paypal`, but current controller/service implementation is payOS plus mock only.
- Seller layout/profile makes a duplicate profile GET on `/seller/profile`; no shared profile context exists.
- Socket.IO has no tracked shared adapter; horizontal realtime scaling requires architecture work.
- Admin delivery and auto-release workers are in-process. Other external mail/provider effects do not share a general durable job framework.
- Maintenance cache is per process, so instances can disagree up to configured TTL; no shared invalidation exists.

## 25. Recently Completed Major Work

These are implemented source capabilities, not future plans:

- Coupon lifecycle, reservation expiry, min/max discount rules, public/private semantics, and checkout integration.
- Checkout/payment idempotency and late-payment reconciliation after cancellation.
- Durable asynchronous Admin notification delivery, incident aggregation, and Admin action counts.
- Public marketplace server-first data/SEO/error/maintenance handling.
- Product `admin_hidden` moderation lock.
- Persistent HARD/READ_ONLY/PARTIAL scheduled Maintenance Mode across HTTP, websocket, Admin UI, and frontend UX.
- Seller approval workflow and non-approved Seller Center UX enforcement.
- Automatic seller transaction release with refund/dispute holds.
- Refund/cancellation/manual-refund-destination workflow and Vietnamese refund status mapping.
- Dispute creation/comment private attachments and shared image viewer.
- Safe R2 cleanup lifecycle, concurrency-safe active source replacement, and dry-run-first orphan audit CLI.

## 26. Deprecated or Outdated Assumptions

Do **not** carry these older claims into future work:

- “Seller status is UI-only or pending sellers can use seller business APIs.” Seller approval guard now enforces approval.
- “Refund/cancellation flow is absent.” It is a persistent, transactional workflow.
- “Dispute attachments do not exist.” They are private R2 attachments with controlled streaming.
- “Product source replacement leaves multiple active files/old objects without lifecycle handling.” The service now locks product state, commits the new active source first, and cleans old objects best-effort.
- “Chat recall always leaves images indefinitely.” Unreported recalled images are cleaned; reported-conversation evidence is retained.
- “Maintenance is simple boolean hard block only.” Modes, schedules, partial scopes, critical exceptions, socket enforcement, and Admin recovery exist.
- “All product transaction release is manual.” Automatic release worker exists, alongside manual Admin controls.

## 27. Rules for Future AI Sessions

1. Start with `git status`, `git diff --stat`, and `git diff --cached --stat`; preserve all concurrent changes.
2. Treat source/schema/migrations as authority. Update this handoff when a cross-cutting capability changes.
3. Read controller + service + DTO + Prisma model/migration + frontend client/component together for cross-stack changes.
4. Keep backend ownership/role/approval checks even if frontend already hides an action.
5. For schema changes, add a correctly ordered Prisma migration and reason about existing data; do not run production migration implicitly.
6. Keep external I/O outside interactive financial/asset transactions. Follow DB-first then post-commit R2 cleanup with compensating cleanup for new uploads.
7. Preserve checkout, coupon, payment, refund, wallet, payout, and notification idempotency/locking/audit behavior.
8. Preserve maintenance metadata/critical exceptions and verify REST plus Socket.IO; do not equate URL path with Admin identity.
9. Use shared Neo Brutalism primitives and centralized label mappings rather than duplicating one-off UI logic.
10. Do not expose `.env` values, provider secrets, private R2 keys, signed URLs, token material, or connection strings.
11. Run proportionate verification. Backend tests require a guarded `_test` database; provider/realtime/browser workflows need explicit manual verification.
12. `storage:orphan-audit` is safe dry-run by default. Never run `--delete` against any environment without reviewing candidates and confirming target bucket/database.
