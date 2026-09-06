# CodeMarket / PHODEV.STORE — Project Context Handoff

> Source-verified snapshot: 2026-09-05
> Repository: `E:\Project\CodeMarket`
> Branch/HEAD: `feat/admin-product-file-management` / `a4bbeaa`
> Status: implemented unless a section explicitly says partial, planned, or unverified. This is a compact AI handoff, not full documentation.

## Source authority and current scope

- Use current source as truth, then Prisma schema/migrations, tests, configuration examples, and only then this file or older documentation.
- The repository contains three separately packaged applications: `codemarket-backend`, `codemarket-frontend`, and `codemarket-zalo-miniapp`. It is not configured as an npm workspace.
- Repository evidence cannot prove deployed versions, applied production migrations, provider credentials, data health, or runtime topology. Production runtime configuration is unverified.

## Architecture

### Backend

- NestJS 10 REST and Socket.IO application, TypeScript, Prisma 6/MySQL, Nodemailer SMTP, payOS, and Cloudflare R2 through the S3 SDK. `main.ts` exposes the global `/api` prefix and Swagger at `/api/docs`.
- `AppModule` imports auth/users/roles, seller approval and seller/public-seller domains, catalog/categories, cart/coupons/orders/payments/downloads, reviews/reports, disputes/refunds, chat, wallet/payouts, notifications, announcements, maintenance/health, Admin, and R2 cleanup operations.
- Global request controls are `ThrottlerGuard` followed by `MaintenanceGuard`, Helmet, credentialed allowlisted CORS, bounded request bodies, strict transform/whitelist validation, request logging, and a shared HTTP exception filter.
- Prisma uses the direct MySQL `DATABASE_URL`; no Prisma Data Proxy/Accelerate, Redis, external queue, or scheduler framework is present.
- All four background workers run inside every enabled NestJS application process; there is no separately deployed worker service.
- Chat realtime uses the `/chat` Socket.IO namespace. Socket authentication accepts the same access JWT from cookie or bearer auth and separately enforces maintenance/write rules.

### Next.js web frontend

- Next.js 15 App Router with React 19, TypeScript, Tailwind, Lucide, and a Neo Brutalism design system. Public marketplace pages are server-first; authenticated business areas are client-driven.
- Route areas include public marketplace/product/category/seller/ranking/policies, authentication, buyer dashboard/downloads/refunds/disputes/reports/settings, cart/checkout, messages, notifications, Seller Center, Admin, and `/maintenance`.
- `ApplicationShell` composes `AuthProvider`, `ChatSocketProvider`, `NotificationProvider`, announcement popup, header, maintenance banner, and footer. Shared API helpers implement cookie auth, single-flight refresh, and one retry; XHR is retained where upload progress is needed.
- `middleware.ts` performs UX redirects/no-index handling and checks HARD maintenance, but decoded JWT role and client gates are never an authorization boundary.
- Admin navigation groups Accounts, Products, Transactions, Moderation, Seller finance, and Operations. Seller navigation groups the wallet/revenue/payout/bank pages under Finance; non-approved sellers see only profile/contact/approval recovery UI.
- Admin and seller actionable badges refresh on route/focus/custom events and poll every 60 seconds. Notification unread state reconciles from Socket.IO events, reconnect/focus/visibility, not a fixed polling loop. Chat uses Socket.IO with polling transport fallback.
- Shared primitives include responsive dashboard shells, dialogs/confirm dialogs, input dialogs, pagination, status badges, image viewers, buttons, switches, and support/contact UI. Reuse these before adding parallel primitives.

### Zalo Mini App

- Implemented buyer-facing Vite/React 18 app using ZMP SDK, ZaUI, Tailwind, a shared Snackbar/ConfirmModal layer, and a central API/error boundary.
- Implemented routes: home/product discovery and detail, public seller storefront, protected cart/checkout, order list/detail, refund list/detail, dispute list/detail, and profile.
- Zalo SDK access tokens are verified by the backend. CodeMarket access/refresh JWTs are returned in the response body, stored through Zalo `nativeStorage`, and sent as bearer tokens. The client performs single-flight refresh and clears cart/checkout attempt state on session invalidation.
- Checkout uses stable client attempt idempotency, displays the backend-provided VietQR payload locally, resumes existing PayOS payments, reconciles only through the buyer-scoped backend endpoint, and polls status every five seconds for at most 24 intervals. The client cannot mark an order paid.
- Post-purchase flows use owner-scoped backend APIs for retained version downloads, reviews, manual-bank refund requests, disputes/comments, and private attachment streaming. Blob URLs are short-lived client presentation details, not public storage URLs.
- Production Mini App bundles resolve to production mode and require an HTTPS non-localhost API origin. Dev auth is available only in a development browser build and the backend registers its controller only when `NODE_ENV=development`.
- Not implemented in the Mini App: chat, in-app notification center, announcements, favorites/wishlist, Seller Center, Admin, or Zalo OA messaging/linking.

## Prisma and database invariants

- The MySQL schema has 35 ordered migration directories. The latest is `20260904110000_add_product_versioning`; the immediately preceding financial migration is `20260903190000_add_payout_ledger_idempotency`. Never edit an applied migration; add a new migration only after impact review.
- Core models cover roles/users/Zalo identities and auth tokens; sellers/wallets/adjustments/transactions/payout methods and requests; categories/products/images/versioned files; carts/orders/items/payments/coupons/redemptions/downloads; reviews/product reports/incidents; conversations/messages/reports/quick replies; disputes/comments/refunds; notifications/email deliveries/preferences; announcements/audit logs/maintenance; and R2 cleanup jobs.
- Identity and ownership uniqueness includes user email/username/Google ID, `(provider, providerUserId)` for `UserIdentity`, seller user/shop/slug, cart user and `(cartId, productId)`, review `(userId, productId)`, conversation `(buyerId, sellerId, productId)`, and dispute `(orderItemId, buyerId)`.
- Checkout/payment idempotency includes order `(userId, checkoutKey)`, unique order number, `Payment.intentKey`, and unique payOS `orderCode`.
- Coupon invariants include `(productId, code)`, one redemption per order item, and aggregate `(couponId, userId)` usage. Reservation, coupon total, and user usage counters must transition together.
- Financial uniqueness includes sale transaction `(orderItemId, sellerId, type)`, one payout ledger row per `payoutRequestId`, refund unique order item/dispute/source transaction/ledger transaction/manual reference/idempotency key, payout idempotency key, and wallet adjustment idempotency key.
- Notification and cleanup intents use unique dedupe/idempotency keys; notification preference is unique by `(userId, category)`.

### Product source/version invariant

- `ProductFile` is an immutable retained release. Version is strict numeric SemVer (`x.y.z`) and unique per product. A new version must compare greater than the current version.
- `Product.currentProductFileId` is the authoritative current-source pointer and is unique. New version creation locks product assets, deactivates prior `isActive` rows, creates the next file, moves the pointer, and returns an approved product to `pending` moderation.
- A version has `publishedAt = null` until Admin approves the product. Checkout accepts only an approved product whose current file is non-deleted, versioned, and published.
- `OrderItem.productFileId` snapshots the exact current release during checkout. Its foreign key uses `ON DELETE RESTRICT`; do not delete a referenced release or its R2 object.
- Paid, non-fully-refunded buyers may list/download retained published releases for a purchased product; `Download.productFileId` records which release was streamed. Historical source objects are live references, not cleanup candidates.
- The legacy source replacement endpoint remains for compatibility but rejects replacement. Sellers must publish a new immutable version.

## Current feature status

### Authentication and users

- Credentials register/login, email verification/resend, password change/reset, rotating hashed refresh-token records, logout revocation, Google OAuth, and Zalo Mini App login/link/refresh/logout are implemented.
- Web auth uses secure/httpOnly access and refresh cookies in production. JWT validation reloads the user and rejects missing, deleted, or blocked accounts. Mini App auth uses bearer tokens.
- Roles are `user`, `seller`, and `admin`. Seller state is independently `pending`, `approved`, `rejected`, or `suspended`; `RolesGuard` and `SellerApprovalGuard` are backend boundaries.
- Zalo linking never trusts a client-supplied Zalo user ID or auto-matches names. The backend calls `graph.zalo.me/v2.0/me`, requires explicit linking to an existing verified credential account, and rejects conflicting identities.

### Products, files, moderation, and reports

- Seller product CRUD, draft/submit/hide/show/soft-delete, public catalog/filtering, category management, image upload/reorder/delete, coupons, reviews, product reports/incidents, and Admin moderation are implemented.
- Product states are `draft`, `pending`, `approved`, `rejected`, `hidden`, and `admin_hidden`. Seller hide/show and Admin hide/show have different transition authority.
- Initial source creation and later immutable versions support backend-proxied uploads and direct private-R2 upload sessions with progress. Direct finalize checks upload ID/context/original name/extension/MIME/declared-vs-actual size before committing metadata.
- Seller UI manages current source and paginated version history. Admin can inspect current/history metadata, download authorized private files, and use the global `/admin/system/files` inventory. Public DTOs do not expose bucket/key/path/checksum fields.
- Upload validation does not inspect archive contents or scan for malware.

### Cart, checkout, orders, and payments

- Cart is persistent per user, has one row per product, supports product coupons, and is revalidated server-side at checkout. Self-purchase, unavailable/unpublished source, invalid price, and coupon violations are rejected.
- Checkout uses the caller idempotency key plus unique `(userId, checkoutKey)`, product row locks in deterministic order, Read Committed isolation, a 15-second transaction timeout, and up to two retries for deadlock/transaction conflicts. Product/file and financial snapshots are created atomically with coupon reservations.
- PayOS intent creation uses an atomic database claim/lease and stale-claim recovery. The external create/cancel/status calls occur outside interactive DB transactions; a second short transaction attaches provider data only if the order is still payable.
- The payOS webhook is allowed during maintenance but still verifies the provider payload, order code/link/amount, locks the order, and idempotently settles payment/order/coupons/sales/wallet/cart/notification intents in one transaction.
- Buyer-scoped reconciliation verifies provider payment-link/order-code/amount and reuses the same finalization path. Pending links can resume; terminal links can be retried without blindly creating duplicates.
- Cancellation locks the order, releases coupon reservations, marks non-success payments cancelled, then best-effort cancels payOS links after commit. A verified late payment after cancellation becomes a paid order plus mandatory approved manual-refund records with seller funds held.
- Mock payment is implemented for tests/development but both controller and service return 404 in production. Prisma enum values `vnpay`, `momo`, and `paypal` are not backed by provider implementations.

### Seller finance and payouts

- Successful order items create idempotent sale ledger rows and update wallet totals. Net seller funds remain pending until `SELLER_TRANSACTION_HOLD_DAYS` (default 7), and active refund/dispute state blocks release.
- Automatic/manual release and hold use order-item/transaction/wallet locks plus guarded updates. Admin wallet credit/debit adjustments require reason, note, idempotency key, balance checks, immutable adjustment history, and audit logs.
- Seller payout requests snapshot bank data, validate allowed amounts, effective available balance and Vietnam-day limit, lock the wallet, and use a seller-scoped idempotency key. Admin approve/reject/mark-paid is implemented.
- Mark-paid locks the wallet, conditionally transitions the payout, decrements available/increments withdrawn balance, and creates exactly one payout ledger transaction through unique `payoutRequestId`.

### Refunds and disputes

- Refunds are one per order item with sources for buyer request, dispute, late payment, or Admin. Buyer requests snapshot a normalized manual-bank destination and hold coupled seller funds atomically.
- Admin can approve/reject and manually complete with a unique reconciliation reference. Completion reverses the seller ledger exactly once, updates wallet/refund/order/dispute state in one transaction, and revokes download entitlement only at `COMPLETED`.
- Financial refund/dispute flows lock order item before refund/transaction/wallet rows to preserve lock ordering. Failure paths retain retryable state/audit evidence rather than silently changing balances.
- Disputes support buyer creation, scoped buyer/seller/Admin lists and comments, Admin resolution, and up to configured JPG/PNG/WEBP/PDF private attachments. Creation/comment upload happens before DB commit and compensating cleanup runs if persistence fails.
- Attachment identifiers are resolved from stored metadata; backend ownership/participant/Admin checks run before private R2 streaming with private/no-store headers. Seller access additionally requires approved seller state.

### Chat

- Conversations are unique per buyer/seller/product. REST supports stable cursor pagination, unread/read state, send, image upload, 10-minute recall, reports, moderation locks, seller quick replies, and at most three pinned messages per conversation.
- Socket.IO supplies room updates, presence, typing, read state, message changes, and notification events. Contact/external-contact patterns are blocked by message validation.
- Chat images are in the public image bucket. Revoked media is best-effort deleted unless a report requires evidence retention; reported conversation metadata remains a live storage reference.

### Notifications

- User in-app notifications are durable MySQL rows with owner-scoped list/read/read-all/unread-count APIs and unique dedupe keys. Realtime emits occur after commit when flows use transactions.
- User email delivery is a separate durable MySQL intent for selected notification types. Preferences are sparse per-user/category rows with centralized defaults; mandatory order/payment, refund/dispute, seller-account, and payout categories cannot be disabled. Preferences suppress future email enqueue only, never in-app history/realtime.
- Admin operational emails for disputes, payouts, chat reports, product-report escalation, and R2 failures use the durable `AdminNotificationDelivery` queue with idempotency keys. Chat-moderation emails remain synchronous best-effort paths; auth/security emails are also sent directly rather than through a durable queue.
- `notification unread count` means unread `UserNotification` rows. Admin/seller sidebar badges are separate business-action counts derived from pending sellers/products/refunds/disputes/reports/payouts/transactions; marking a notification read does not change those queues.

### Maintenance, ranking, announcements, and Admin operations

- Persistent maintenance supports `OFF`, `HARD`, `READ_ONLY`, and scheduled `PARTIAL` scope blocking for checkout, chat, uploads, seller operations, reviews/reports, and downloads. The effective state is calculated at read time; there is no scheduler job.
- Health/system status, auth recovery, Admin-only routes, and payOS webhook/status/reconciliation exceptions remain reachable as explicitly annotated. Maintenance bypass never bypasses JWT/role/ownership/throttling/webhook validation. Guard lookup failure is logged and fails open.
- Public `GET /api/sellers/ranking` supports `week`, `month`, and `all`, limits to 50, scores eligible active approved sellers from aggregate sales/revenue/rating/reviews/products, excludes refunded/self activity, and uses deterministic tie-breaks. Public DTOs omit revenue.
- Ranking computation has per-period single-flight and an in-memory 10-minute cache. Invalidation is process-local and currently called for selected Admin user/seller/product moderation changes, not every sale/review mutation.
- Announcements have Admin list/detail/create/update/toggle/delete, optional start/end windows, a public active endpoint, deterministic `createdAt DESC, id DESC` order, and a dismissible web popup using localStorage.
- Admin operations cover users/roles, seller approval, products/categories and private source inspection, orders/manual approval/cancellation, reviews/product reports/chat reports and locks, refunds/disputes, seller transactions/wallet adjustments/payouts, audit logs, maintenance, announcements, action counts, and R2 cleanup monitoring/retry. All Admin mutation/read surfaces are backend role guarded.

## Background processing

| Worker | Trigger and persistence | Claim/retry/concurrency | Failure behavior |
| --- | --- | --- | --- |
| Seller transaction release | In-process; immediate start then default 60 s polling of persistent eligible sale rows; enabled by default outside tests | Default batch 50; sequential; wallet service uses row locks/conditional claim, so concurrent instances are idempotent; no separate job/attempt/lease record | One item failure is logged and batch continues; eligible rows are retried on later polls without a terminal attempt budget |
| User email delivery | In-process; default 2 s polling of durable `UserEmailDelivery`; enabled by default outside tests | Default batch 10, concurrency 2; atomic claim, worker ID, 2-minute lease recovery; default three attempts and configurable backoff | Missing recipient/mail config becomes `SKIPPED`; invalid payload or exhausted send becomes `FAILED` |
| Admin notification delivery | In-process; default 2 s polling of durable `AdminNotificationDelivery`; enabled by default outside tests | Default batch 10, concurrency 2; atomic claim, worker ID, 2-minute lease recovery; default three attempts/backoff; SMTP 4xx is retryable and 5xx/auth/envelope/message errors are terminal | Misconfiguration becomes `SKIPPED`; exhausted/permanent errors become `FAILED` with redacted diagnostic text |
| R2 cleanup | In-process; default 5 s polling of durable `R2CleanupJob`; runs only when `R2_CLEANUP_WORKER_ENABLED=true` | Default batch 20, concurrency 2; atomic claim, worker ID, 2-minute lease recovery; default max 8 attempts and capped exponential backoff | Re-checks DB references immediately before delete; missing object is success, referenced object is `SKIPPED_REFERENCED`, terminal failure is alerted and can be retried by Admin |

## Storage and Cloudflare R2

- R2 uses separate configured public-image and private-file buckets. Product/demo/seller/chat images are public; product source releases and dispute attachments are private and stream only after backend authorization.
- MySQL references are authoritative. Uploads occur before DB persistence and are compensated on failure; reference replacement/deletion commits DB state before cleanup. Product source versions are retained rather than replacing/deleting the previous release.
- Normal cleanup first attempts deletion. Non-404 failure is deduplicated into the persistent queue; if queue persistence also fails, both failures are logged. The queue accepts only configured logical buckets.
- Reference checks cover product images, seller/user/category/product URLs, retained/report-evidence chat media, every non-deleted versioned/active product file, and dispute attachment metadata.
- `storage:orphan-audit` is dry-run by default, scans paginated bucket listings, enforces at least the configured grace period, supports allow/deny/prefix/report controls, rejects unknown namespaces, and reports candidates. Deletion requires explicit `--delete`, is batch bounded, re-checks the DB immediately before deletion, and queues failed deletes.
- Admin R2 operations expose summary/list/detail and bounded retry of existing failed jobs. They do not accept arbitrary keys and do not delete inside the request.

## Security invariants

1. Backend JWT, role, seller approval, ownership, state-transition, and financial checks are authoritative. Frontend route visibility is UX only.
2. Web cookies are httpOnly and production-secure; Mini App bearer tokens must never enter URLs/logs. Refresh tokens are stored server-side only as hashes and rotate on refresh.
3. Never expose product source keys, dispute attachment keys, payment `intentKey`, raw provider payloads, or internal dedupe/lease values in public DTOs.
4. Product source and dispute attachments must be streamed through authorized backend endpoints. Chat images are intentionally public; preserve evidence retention rules before cleanup.
5. Never trust a client-supplied R2 key. Direct upload finalize must reconstruct the seller-owned prefix and verify signed metadata, type, and exact size.
6. payOS webhook maintenance access does not weaken signature, amount, order/link mapping, or idempotent settlement validation.
7. Maintenance Admin bypass is based on authenticated Admin-only metadata/role, not a header/query/path convention. Socket writes have their own enforcement.
8. Preserve audit logs and immutable financial/version history; corrections use explicit adjustment/reversal ledger rows, not destructive edits.

## Transaction and financial safety

- Preserve deterministic row-lock order and guarded `updateMany` transitions. Checkout, cancellation, settlement, refund/dispute, release, wallet adjustment, and payout paths are designed for concurrent retries.
- Keep the order/file/price/coupon snapshots and coupon reservations in the checkout transaction. Post-commit realtime emission must not be moved into the transaction.
- Keep payOS, SMTP, R2, and other network I/O outside interactive financial transactions. Use a DB intent/claim, commit authoritative state, call the provider, then reconcile with conditional/idempotent writes.
- A payOS provider call can succeed while local finalization races or fails. Preserve stale intent recovery, provider reconciliation, late-payment refund creation, and observable best-effort cancellation.
- Never release seller funds while an active refund/dispute exists. Never complete a refund or payout without locking/rechecking current wallet and ledger state.
- Do not remove unique idempotency constraints or `OrderItem.productFileId`/payout/refund ledger links. They are correctness boundaries, not optional indexes.

## Configuration and deployment

- Backend reads `codemarket-backend/.env` only. `.env.example` documents MySQL, JWT/cookies/CORS, Google/Zalo-facing auth behavior, SMTP, payOS, R2/upload limits, coupon reservation, maintenance, and all worker controls. Never copy secrets into context or source.
- Web frontend uses `NEXT_PUBLIC_*` API/site/public-image/support/UX-limit variables. Public SSR fetches use no-store behavior and must remain isolated from browser auth helpers.
- Mini App uses public `APP_ID`, API origin, app name/environment, debug flag, and default-false dev-auth flag. PayOS/R2/JWT/SMTP/database secrets remain backend-only.
- Tests guard integration DB preparation by requiring `TEST_DATABASE_URL` with a database name ending `_test`; the preparation script runs migrations only there.
- No Docker/Compose, CI workflow, process manager, or hosting-as-code contract exists in the repository. MySQL/R2/SMTP/payOS availability, applied production migrations, CDN/proxy behavior, multi-instance Socket.IO/workers, backups, monitoring, and rollback are unverified.

## Known Technical Debt

- JWT secrets fall back to predictable `change-me-*` values if configuration is missing → a production misconfiguration could issue forgeable tokens → add startup configuration validation and fail closed outside development/tests.
- Maintenance/ranking caches and Socket.IO rooms are process-local; there is no Redis adapter/shared cache → multi-instance nodes can serve stale ranking/maintenance state and realtime events reach only clients on the emitting node → introduce shared invalidation/pub-sub after topology is defined.
- Ranking invalidation is limited to selected Admin mutations → new sales/reviews can remain absent for the 10-minute TTL → invalidate on all score-affecting events or use versioned/shared cache data.
- Compatibility array endpoints for orders/payments/downloads/version histories remain alongside bounded page/cursor endpoints → large accounts can produce unbounded responses and duplicate client contracts → migrate remaining callers, then remove through an explicit API-version/deprecation plan.
- Auth/security email paths are synchronous and chat-moderation email is synchronous/best-effort, while unused legacy seller sale/payout SMTP helper code remains → delivery retry/observability is inconsistent and dead code obscures the real path → consolidate durable email intents and remove helpers after call-site audit.
- Source archives are checked only by extension, MIME, size, and upload metadata → malicious or misleading archive contents can reach buyers → add isolated malware/archive inspection before publication.
- Web `npm run lint` invokes interactive deprecated `next lint`; the web app has no automated tests, and Mini App coverage is only two small unit files → non-interactive CI quality gates are incomplete → migrate to ESLint CLI and add focused component/E2E coverage for auth/payment/private-file flows.
- Seller profile is fetched independently by `SellerLayoutShell` and `/seller/profile` → duplicate requests and state drift are possible → introduce a shared seller-profile provider/cache without weakening backend approval checks.
- All workers share API process resources → outages/deploys pause background work and scaling API nodes also scales pollers → move durable workers to an independently deployable process when operational load justifies it.

## Planned / Not Implemented

- Redis/managed shared cache, Socket.IO adapter/pub-sub, external queue service, and a dedicated worker deployment.
- Mini App chat, notifications, announcements, favorites/wishlist, seller/admin workflows, and Zalo OA messaging/linking.
- Payment providers for `vnpay`, `momo`, or `paypal`; only payOS and non-production mock flows exist.
- Source malware/archive scanning, automated CI/CD/container deployment, and repository-defined production monitoring/backups/rollback.
- Full browser/real-device E2E automation, including Zalo iOS/Android private file handling and real PayOS recovery.

## Rules for Future AI Sessions

1. Start with `git status`, current HEAD, and source/schema/test inspection. Preserve unrelated or concurrent work.
2. For cross-stack changes, inspect controller, DTO, service, Prisma model/migration, API client/type, and UI together. Do not change a response contract merely for refactoring.
3. Do not edit existing migrations or make destructive schema changes without impact/data-migration analysis. Use a new migration and validate rollback/deploy ordering.
4. Preserve financial idempotency, row locks, conditional transitions, transaction atomicity, and immutable audit/ledger history. Never “fix” balances by rewriting history.
5. Preserve immutable `ProductFile` releases, monotonic SemVer, Admin publication, `currentProductFileId`, and checkout `productFileId` snapshots. Never clean a retained version object.
6. Database references are storage truth. Never delete R2 data before DB commit or without a final reference check where deletion can race. Keep network I/O out of Prisma interactive transactions.
7. Keep product source and dispute assets private behind backend authorization; do not convert them to public/signed client URLs. Respect reported-chat evidence even though chat images are public.
8. Durable workers must retain atomic claim, lease recovery, idempotency/dedupe, retry/backoff, bounded concurrency, redacted errors, and multi-instance safety. Maintenance is not worker shutdown.
9. Preserve payOS signature/mapping checks, intent claim recovery, reconciliation, and late-payment refund behavior. Never let a frontend callback set paid state.
10. Keep notification unread counts distinct from business actionable counts. Email preference changes affect only future optional email intents.
11. Reuse web shared shells/dialogs/pagination/status mappings. In Mini App, use installed-version ZaUI primitives plus Tailwind, no app-owned SCSS/Sass for ordinary styling, and run `check:styles`.
12. Run proportional validation. Integration tests may touch only the guarded `_test` database; never fall back to development/production data.

## Verification snapshot

- Source audit covered module/controller/service/guard/DTO wiring, Prisma schema and all migration names, transaction/worker/storage paths, tests, environment key inventories, Next.js routes/providers/navigation, and Mini App routes/auth/API clients.
- Route/model/worker claims above were checked against current source. No production deploy, migration, R2 deletion, payment, email, or external account action was performed.
- Validation results for this refresh are recorded in the completion report; production runtime behavior remains unverified.
