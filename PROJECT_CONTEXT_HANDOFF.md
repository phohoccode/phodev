# CodeMarket / PHODEV.STORE — Project Context Handoff

> Update status: Completed (documentation refresh only)
> Source-verified snapshot: 2026-08-30
> Repository: `E:\Project\CodeMarket`
> Branch/HEAD: `feat/zalo-miniapp` / `9d95f2f` (Phase 2 Zalo auth worktree)
> The worktree contains the Phase 2 implementation plus a pre-existing Mini App cart edit. This document is a compact handoff, not a substitute for reading source.

## Status and source authority

- Source, Prisma schema/migrations, and the current worktree are authoritative. Older handoff claims are not.
- Phase 2 Zalo Mini App authentication/linking is implemented in the current worktree; this handoff records the new auth boundary and migration. The pre-existing Mini App cart edit remains concurrent work.
- Runtime provider availability (MySQL, R2, SMTP, Google OAuth, payOS) is environment-specific and cannot be proven from the repository.

## Repository and stack

- Monorepo directories: `codemarket-backend` (NestJS REST/Socket.IO API) and `codemarket-frontend` (Next.js App Router).
- Backend: NestJS 10, TypeScript, Prisma 6.19.3 (package ranges are `^6.1.0` but the lockfile resolves 6.19.3), MySQL, Socket.IO, payOS, Nodemailer, Cloudflare R2/S3 SDK.
- Frontend: Next.js 15 (installed 15.5.x), React 19, TypeScript, Tailwind CSS, Lucide, `socket.io-client`; Neo Brutalism UI and Plus Jakarta Sans.
- Backend scripts: `npm run build`, `npm run start:dev`, `npm run test` (integration suite), `npm run prisma:generate`, `npm run prisma:migrate`, `npm run storage:orphan-audit` (dry-run default), `npm run storage:orphan-cleanup -- --delete` (explicit destructive mode).
- Frontend scripts: `npm run dev`, `npm run build`, `npm run start`, `npm run lint`. There is no frontend test script.

## Backend architecture

- `AppModule` loads `.env` only, sets global `/api`, and imports auth, users/roles, seller approval/seller/sellers, products/categories, cart/coupons, orders/payments/downloads, refunds/disputes/reviews/reports, chat, wallet, notifications, announcements, health, maintenance, and R2 cleanup operations.
- Global guard registration is `ThrottlerGuard` then `MaintenanceGuard`. Request logging middleware, Helmet, CORS with credentials, bounded JSON/urlencoded bodies, strict `ValidationPipe`, and a common HTTP exception filter are enabled in `main.ts`.
- Authenticated REST APIs use httpOnly `access_token` and `refresh_token` cookies. JWT strategy reloads the user and rejects blocked/deleted accounts; `RolesGuard` and `SellerApprovalGuard` remain backend security boundaries.
- Zalo Mini App authentication uses a server-verified Zalo access token, a `UserIdentity` row, and CodeMarket JWT access/refresh tokens returned in the response body. Mini App clients send `Authorization: Bearer` and persist tokens through Zalo `nativeStorage`; browser cookies/localStorage are not used by the Mini App.
- Socket.IO chat is a separate `/chat` namespace with cookie/bearer authentication and its own maintenance checks; REST authorization is not assumed to protect socket events.
- Prisma connects directly to the MySQL `DATABASE_URL`; no Accelerate/Data Proxy configuration is present.

## Frontend architecture and routes

- Route groups: public marketplace (`app/(public)`), auth (`app/(auth)`), buyer dashboard, seller center, Admin dashboard, cart/checkout, messages, notifications, and `/maintenance`.
- Public product/category/seller/top-seller pages are server-first. `lib/server/public-marketplace.ts` uses `fetch(..., { cache: "no-store" })`, handles structured HARD maintenance errors, and redirects to `/maintenance`.
- Browser auth/business calls use shared clients in `lib/api.ts`, `lib/auth.ts`, `lib/seller.ts`, `lib/commerce.ts`, `lib/chat.ts`, etc. `authenticatedFetch`/`refreshSession` provides single-flight refresh and one retry for JSON, FormData and Blob requests; chat keeps XHR progress mechanics while sharing auth refresh behavior.
- `AuthProvider` owns current-user state; `AuthGate` handles client-side role/profile UX. Frontend visibility and redirects never replace backend authorization.
- `middleware.ts` checks `/api/system/status` for effective HARD maintenance, skips static assets, exempts `/maintenance`, auth callback, policy pages, payment return pages, and Admin paths, and adds no-index headers to private areas.
- Shared UI primitives include `Button`, `Switch`, dialogs/confirm dialogs, status badges, image loading/viewers, list headers, and dashboard shells. User-facing status/enum labels should use centralized i18n/formatter mappings.
- Admin sidebar is grouped into Accounts, Catalog, Orders & cases, Moderation, Seller finance, and Operations; parent badges aggregate actionable child counts. Seller sidebar has a Finance group and shows only Profile plus `SellerApprovalNotice` for non-approved sellers.

## Prisma data model and migrations

- MySQL schema contains users/roles, seller profiles, products/images/files, carts/orders/items/payments, reviews, coupons/redemptions, downloads, reports/incidents, chat/conversations/messages/reports, disputes/comments, seller wallets/transactions/payouts, refunds, announcements, audit logs, maintenance settings, admin/user notification deliveries, notification preferences, R2 cleanup jobs, and auth tokens.
- Important uniqueness/idempotency: user email/username/google ID; seller slug; cart item `[cartId, productId]`; order `[userId, checkoutKey]` and order number; review `[userId, productId]`; coupon `[productId, code]`; conversation `[buyerId, sellerId, productId]`; seller transaction `[orderItemId, sellerId, type]`; refund order-item/dispute/idempotency/source/ledger keys; payout idempotency; notification and delivery dedupe keys; preference `[userId, category]`; R2 cleanup dedupe key.
- Financial/moderation enums include seller/product/order/payment/refund/dispute/payout/maintenance modes and scopes. Preserve enum/API contracts; map them to Vietnamese labels in the UI.
- Current migration history has 33 entries, ending with `20260830110000_add_user_identities`. Treat this ordered history as immutable when adding a new migration.
- Verification during this audit: `npx prisma validate` passed and local `npx prisma migrate status` reported the `codemarket` database up to date. Production migrations were not run.

## Feature status

### Seller approval and products

- Seller statuses are `pending`, `approved`, `rejected`, and `suspended`. `SellerApprovalGuard` protects business endpoints; profile read/update/avatar and become-seller paths explicitly allow unapproved sellers so they can recover/submit their profile.
- Approved sellers receive the full Seller Center. Non-approved sellers receive Profile and an approval notice; seller products/orders/revenue/wallet/payout business APIs remain blocked server-side.
- Product lifecycle includes draft/pending/approved/rejected/hidden/admin-hidden. `admin_hidden` is an Admin-only moderation state and must not be conflated with seller hide/show.

### Coupons, checkout, orders and payments

- Coupons support fixed/percent discounts, public/private semantics, min-order/max-discount rules, reservation expiry, usage limits, and atomic redemption transitions.
- Checkout is server-side and revalidates price/availability/coupons. `OrdersService.createFromCart` uses a unique checkout key, short read-committed transaction, row locking, and deadlock/unique-conflict retry.
- Payment intent creation is idempotent. payOS webhook route is `POST /api/payments/payos/webhook`; provider verification occurs before settlement and is intentionally allowed during maintenance. Checkout/payment creation is blocked in HARD maintenance.
- Cancellation handles pending order/payment state. A late payOS payment after cancellation enters the late-payment refund/reconciliation path rather than silently losing funds. Mock payment exists for authenticated flows and is not source-gated to development.
- Downloads require a paid buyer-owned order and stream the product's current active private R2 source. No source-version snapshot is stored on `OrderItem`.

### Refunds, disputes and attachments

- Refunds are persistent, one per order item, idempotent, and transition `REQUESTED → APPROVED → COMPLETED` or `REJECTED`/`FAILED`. Manual bank destinations are stored separately from provider status. Admin endpoints are role-protected.
- Refund/dispute/seller-transaction/wallet updates use MySQL transactions and `FOR UPDATE` locks where state is coupled. External payOS/SMTP calls stay outside authoritative financial transactions.
- Disputes are buyer/seller/Admin scoped, support comments and private R2 attachments, and hold/reconcile seller funds through the refund lifecycle. Reported-conversation/chat evidence is retained; failed attachment persistence triggers compensating cleanup.

### Seller wallet, payouts and automatic release

- Paid order items create idempotent seller sale transactions. Funds are pending for `SELLER_TRANSACTION_HOLD_DAYS` (default 7), held by active refund/dispute, and released only through guarded wallet transitions.
- `SellerTransactionReleaseWorker` polls pending sales and atomically releases/holds them. Admin can manually release/hold and adjust seller wallet balances with idempotency keys, audit logs, and strict role checks.
- Seller payout requests enforce available balance, allowed amounts, idempotency and daily limits; Admin approves/rejects/marks paid. Durable user notification events exist, but legacy direct seller sale/payout SMTP helpers are still present in payment/admin/wallet services (see debt).

### Chat

- Conversation identity is unique per buyer/seller/product. REST supports cursor pagination, unread/read, pins, quick replies, send/recall/report and moderation locks. Socket.IO supplies realtime rooms, presence and notifications.
- Message validation blocks contact/external-contact patterns. Images use public R2 keys with metadata. Recall is limited to 10 minutes; images in reported conversations are retained as evidence, otherwise deletion is best-effort.
- Pinning is bounded to three messages per conversation. Approved seller access is required for seller quick replies. Socket maintenance checks block non-Admin writes in HARD/READ_ONLY/PARTIAL scope modes.

### Notifications and email preferences

- `UserNotificationService` persists deduplicated in-app notifications, emits realtime events, and calls `UserEmailDeliveryService` with the same Prisma/transaction client when applicable.
- User email delivery is durable MySQL intent (`PENDING/PROCESSING/SENT/FAILED/SKIPPED`) with atomic claim, lease recovery, retry/backoff, idempotency and an in-process `UserEmailDeliveryWorker`. SMTP is never inside business transactions.
- `NotificationPreferenceService` exposes `GET/PATCH /api/notifications/preferences`, uses the authenticated user only (no userId input), sparse rows with policy defaults, and atomic MySQL upsert. Mandatory categories cannot be disabled; optional categories suppress only future email enqueue while in-app notification/realtime history remains.
- Current categories: `ORDERS_AND_PAYMENTS`, `REFUNDS_AND_DISPUTES`, `SELLER_SALES`, `SELLER_ACCOUNT`, `PRODUCT_MODERATION`, `PAYOUTS`. Policy/event mapping is centralized in `notification-preference-policy.ts`; Admin notification delivery and auth/security mail are separate.
- Notification Center is available at `/notifications`; buyer settings are at `/dashboard/settings/notifications`. Seller-only categories appear only when a seller profile exists.

### Zalo Mini App authentication (Phase 2)

- Backend endpoints are `POST /api/auth/zalo/miniapp`, `POST /api/auth/zalo/link`, `POST /api/auth/zalo/refresh`, and `POST /api/auth/zalo/logout`. All are explicitly available during maintenance; throttling and normal validation remain active.
- `ZaloClientService` verifies the SDK access token server-side through Zalo Social API (`graph.zalo.me/v2.0/me`). A token is never trusted from a client-supplied user ID/name and no automatic name/email matching is performed.
- `UserIdentity` stores the unique `(provider, providerUserId)` mapping with cascade deletion from `User`. An unlinked Zalo account receives `ACCOUNT_LINK_REQUIRED`; linking requires the existing CodeMarket email, password, and verified email, and conflicting identities are rejected.
- Mini App auth state is centralized in `MiniAppAuthProvider`. Cart, orders, and profile are protected by a shared boundary; home and product discovery remain anonymous. API 401 handling refreshes the Mini App session once through the shared provider, while auth endpoints are excluded from refresh recursion.

### Maintenance mode

- Persistent MySQL setting supports `OFF`, `HARD`, `READ_ONLY`, and `PARTIAL` (scopes: checkout, chat, uploads, seller operations, reviews/reports, downloads), optional schedule/message, audit log, and effective lifecycle state.
- `MaintenanceGuard` is global after throttling. `OPTIONS` passes; explicit metadata allows system status, health, auth recovery, Admin routes, and payOS callbacks. Admin bypass is based on authenticated role/route guards, never a client header/query/path alone. Guard lookup fails open on infrastructure errors and logs the event.
- `/api/system/status` and `/api/health`, `/api/health/live`, `/api/health/ready` remain reachable. Frontend redirects only structured `503` with `code=MAINTENANCE_MODE`; generic 503 remains a normal error.
- Maintenance state is cached per Nest process for up to `MAINTENANCE_CACHE_TTL_MS` (default 3 seconds, capped at 10 seconds). Socket gateway enforces the same policy for realtime actions.

### Seller ranking, announcements and Admin operations

- Public seller ranking (`GET /api/sellers/ranking`) scores only active approved sellers with approved products, excludes self-purchases/refunded reviews/sales, and uses deterministic tie-breakers. Read-time aggregates are cached per period for 10 minutes with single-flight computation and explicit invalidation after moderation changes. Public SSR leaderboard/homepage/SEO routes are implemented.
- Announcements have public active and Admin CRUD/toggle APIs with deterministic ordering and audit metadata.
- Admin covers user/seller approval, products/categories, orders, refunds/disputes, reviews/reports/chat reports, audit logs, payouts/seller transactions, maintenance, announcements, action counts, and R2 cleanup operations. Admin pages use shared shells, grouped navigation, badges, pagination and confirmation dialogs.

### Storage and Cloudflare R2

- MySQL references are authoritative; R2 is a side effect. Public images (products, avatars, chat) and private files (sources, dispute attachments) use validated bucket/key derivation.
- Upload flow is DB-first with compensating cleanup for newly uploaded objects. Replacement commits the new DB reference before best-effort deletion of the old object. Soft-deleted products retain references for restore/history.
- `R2CleanupJob` is a durable MySQL queue with dedupe, atomic claim/lease, retry/backoff, stale recovery, terminal failure alerts and Admin retry operations. `R2CleanupWorker` runs in-process when enabled.
- `npm run storage:orphan-audit` is dry-run by default, uses a grace period (default 24h), checks both buckets and current DB references, and only deletes with explicit `--delete` after review. There is no public cleanup endpoint.

## Background workers and async boundaries

- In-process workers: Admin notification delivery, user email delivery, seller transaction release, and R2 cleanup. They require a live Nest process and enabled environment flags; MySQL claim/lease logic protects multiple processes.
- Product-report and R2 failure alerts aggregate/cool down through durable Admin notification delivery. Background financial/reconciliation work continues during maintenance; maintenance is not application shutdown.
- External SMTP, payOS, and R2 calls are intentionally outside interactive financial/asset transactions. Post-commit effects can fail and must be retryable or observable.

## Non-negotiable invariants

1. Backend authentication, role checks, seller approval, ownership, and payment/refund state are authoritative; frontend UX is not security.
2. Preserve idempotency keys, row locks/conditional updates, auditability, and exactly-once intent semantics for checkout, payments, coupons, refunds, payouts, notifications and cleanup jobs.
3. Never trust arbitrary client R2 keys or delete an old object before the replacement DB reference commits.
4. Do not remove active product sources on soft delete; downloads currently resolve the active source.
5. payOS webhook maintenance bypass preserves signature verification and provider/idempotency checks.
6. Mandatory user emails cannot be disabled; P0 in-app notifications and realtime events remain persisted regardless of email preferences.
7. Reported chat media and dispute attachments are moderation evidence and follow retention rules.
8. Maintenance bypass means only “skip the maintenance block”; it never skips authentication, authorization, throttling, webhook verification or validation.

## Configuration and deployment

- Backend auto-loads `codemarket-backend/.env`; `.env.development` is a local synchronized reference and is not selected by `AppModule`. `.env.example` documents MySQL, CORS, JWT/OAuth, SMTP, R2, uploads, coupons, maintenance, release worker, user/admin email workers and payOS. Never commit secrets.
- Frontend uses `NEXT_PUBLIC_*` API/site/image origins and mirrored UX limits. Public SSR calls are server-only and must not import browser auth code.
- Integration tests use a guarded `TEST_DATABASE_URL` whose database name ends in `_test`; `test/prepare-test-database.js` creates/prepares only that database and runs `prisma migrate deploy` there.
- No Docker/CI deployment contract is established in the audited repository. Production provider credentials, proxy/CDN caching, horizontal worker/socket topology and browser E2E are unverified.

## Known technical debt and risks

- `docs/api-endpoints.md` and parts of `README.md` lag current controllers/features; prefer source and this handoff.
- Frontend `npm run lint` invokes deprecated interactive `next lint` and stops without an ESLint flat config. Backend lint/format scripts are mutating (`--fix`/`--write`); no repository-wide non-mutating lint command is wired.
- Seller profile currently calls `sellerApi.getProfile()` in both `SellerLayoutShell` and `/seller/profile` (two GETs by architecture; React Strict Mode can add development effects). No shared profile context exists.
- Legacy direct SMTP helpers for seller sale-success and payout-paid remain alongside durable user notification events. Audit for duplicate delivery/preference bypass before removing them; do not assume the worker covers those paths.
- Product download has no order-time source version snapshot. Uploads have no malware/archive-content scan in source.
- Mock payments are not environment-gated; enum values include providers not implemented beyond mock/payOS.
- Maintenance and ranking caches are process-local (maintenance ~3s default, ranking 10m); no Redis/shared invalidation or socket adapter exists. Multi-instance deployments can observe stale state and need operational topology/documentation.
- Workers are in-process rather than a separately deployable queue. SMTP/R2/provider outages rely on database retry/alert paths and operational monitoring.
- Generic user email templates remain intentionally generic; domain-specific templates are future polish.

## Planned or explicitly not implemented

- No scheduled automation beyond current maintenance start/end timestamps, no read-only submodes beyond current enum/scopes, and no Phase-4 deployment orchestration.
- No Redis/pub-sub, external queue service, Socket.IO shared adapter, or CDN/proxy redesign.
- No source-versioned downloads, malware scanning, additional payment providers, Zalo Mini App business features beyond Phase-2 authentication/linking, marketing/newsletter preferences, or Auth email preference controls.
- No broad auth/payment rewrite and no database backfill for sparse notification preferences. Existing users rely on policy defaults (currently enabled) so Phase 5 email behavior is preserved.

## Recently completed work represented at HEAD

- Coupon lifecycle and checkout/payment idempotency; cancellation with late-payment reconciliation.
- Refund/dispute/manual destination workflow, seller wallet/transaction release and automatic release worker.
- Seller approval enforcement and non-approved Seller Center UX; product `admin_hidden` moderation lock.
- Durable Admin notifications, product-report aggregation, user notifications, realtime delivery, durable user email delivery and notification preferences.
- Persistent scheduled/partial maintenance across HTTP, Socket.IO and frontend UX.
- Dispute attachments, safe R2 cleanup queue/worker/orphan audit and Admin R2 operations.
- Public marketplace server-first SEO/error handling and seller ranking API/SSR/cache/integrity rules.
- Zalo Mini App foundation and Phase-2 server-verified authentication/account linking.
- Admin/seller action badges, confirmation dialogs, standardized Vietnamese labels/list headers, and grouped sidebar navigation.
- Zalo Mini App Phase 3 marketplace browsing: public product/category/search/detail/seller summary flows with server-backed pagination and visibility filtering.
- Zalo Mini App Phase 4 buyer cart: authenticated persistent Cart/CartItem API integration, shared cart cache/badge, add/remove/clear UX, and CodeMarket profile/logout reuse. Favorites/Wishlist is deferred because no backend model or endpoint exists.
- Zalo Mini App Phase 5 checkout: protected checkout route, server-authoritative cart/coupon pricing, stable session checkout idempotency, PayOS link creation/reuse, ZMP `openWebview` navigation, backend status polling, cart cleanup after paid state, and buyer order list/detail. No payment secrets are shipped to the Mini App.

## Rules for future sessions

1. Begin with `git status`, `git diff --stat`, and `git diff --cached --stat`; preserve concurrent work.
2. Read controller, service, DTO, Prisma model/migration, and frontend client/component together for cross-stack changes.
3. Keep backend ownership/role/approval and financial idempotency/locking even when the UI hides an action.
4. Keep network I/O outside interactive financial/asset transactions; use DB-first state plus compensating/durable cleanup.
5. Preserve maintenance metadata/critical exceptions, payOS verification, Socket.IO enforcement, and generic-vs-maintenance error semantics.
6. Use shared Neo Brutalism primitives and centralized Vietnamese label mappings; do not duplicate UI concerns.
7. Never expose `.env`, credentials, JWT/refresh tokens, private R2 keys, signed URLs, or idempotency internals.
8. Run proportionate verification. Backend integration tests require the guarded `_test` database; provider, realtime and browser flows need explicit manual verification.
9. Treat `storage:orphan-audit` as safe dry-run only; review candidates and target environment before any delete flag.
10. Update this handoff when a cross-cutting capability, schema, migration, worker, auth boundary or deployment assumption changes.

### Mini App Styling Rule

For `codemarket-zalo-miniapp`:

1. Tailwind CSS is the default styling system.
2. New components MUST use Tailwind utilities for normal styling.
3. Do not create new `.scss` or `.sass` files, and do not add CSS Modules for ordinary component styling.
4. Prefer ZaUI primitives plus Tailwind composition for layout, spacing, responsive behavior, typography, colors and states.
5. Global CSS is limited to Tailwind directives, root/global tokens, safe-area helpers, scrollbar behavior, unavoidable ZaUI overrides and global keyframes/utilities that Tailwind cannot reasonably express.
6. Do not use `@apply` as a substitute for component Tailwind utilities.
7. Avoid arbitrary magic values when standard Tailwind tokens work; recurring values belong in the Tailwind theme.
8. Mobile-first responsive design is mandatory across Mini App viewports.
9. A new SCSS/Sass dependency requires explicit justification.

`npm run check:styles` validates that no app-owned SCSS/Sass files are introduced under `codemarket-zalo-miniapp/src`.

### Clipboard

- Feature components use `codemarket-zalo-miniapp/src/utils/clipboard.ts` instead of calling `navigator.clipboard` or `execCommand` directly.
- The shared helper respects the document clipboard policy, uses the browser Clipboard API when available, and falls back to a temporary DOM selection path for embedded runtimes.
- Copy success and failure use the existing ZaUI Snackbar abstraction; no Permissions Policy is broadened for the Mini App.

### ZaUI Usage Rule

For `codemarket-zalo-miniapp`:

1. ZaUI is the default UI primitive library.
2. Before creating a generic UI component, check the official ZaUI documentation.
3. If ZaUI provides a suitable component, use it.
4. Tailwind is used for layout, composition, responsive behavior and domain styling.
5. Custom components are appropriate for domain-specific compositions.
6. A generic custom primitive requires explicit justification when a ZaUI equivalent exists.
7. Do not add another UI/component library without documented need.
8. Use the ZaUI API compatible with the installed version.
9. Prefer official Zalo design and interaction behavior.
10. ZaUI upgrades require a changelog and compatibility audit.

## Verification recorded for this update

- `git status --short --branch`, `git diff --stat`, `git diff --cached --stat`: reviewed on `feat/zalo-miniapp`; pre-existing Mini App cart work was preserved while Phase 2 files were added.
- `npx prisma validate`: passed.
- `npx prisma migrate status`: previously passed for local `codemarket`; Phase 2 migration was applied only to the guarded `codemarket_test` database (33 migrations). Production was not migrated.
- `npm run build` in `codemarket-backend`: passed.
- `npm run build` in `codemarket-frontend`: attempted, but Next.js stopped on `EPERM` opening `.next/trace` because an existing Next dev process owns the generated directory; no source diagnostic was emitted.
- Phase 2 verification: `npx prisma validate`, full `npx prisma generate`, backend `npm run build`, backend test TypeScript check, Mini App `npm run typecheck`, Mini App `npm run build`, focused Zalo auth spec (8/8), and `git diff --check` passed. The full backend run before the focused spec had 19/21 suites pass; the two existing failures are the maintenance TTL timing test and coupon slow-SMTP timing test, both outside Zalo auth.
- `git diff --check`: passed after removing Markdown trailing whitespace.
- Context size reduced from 32,575 bytes / 381 lines to 22,545 bytes / 189 lines while retaining current architecture, invariants, debt, and verification notes.
- Source audit covered backend modules/controllers/services, Prisma schema/migrations, storage/worker paths, frontend app/routes/providers/clients, package scripts and environment key inventories.
- Real-device Zalo SDK login, production CORS/deployment configuration, and interactive Mini App browser QA remain environment-dependent follow-ups.
- Phase 4 verification: Mini App `npm run typecheck`, Mini App `npm run build`, backend `npx prisma validate`, backend `npm run build`, and root `git diff --check` passed. Backend integration test command was not runnable without the guarded `TEST_DATABASE_URL`; no migration was applied.
- Phase 5 verification: Mini App `npm run typecheck`, Mini App `npm run build`, and root `git diff --check` passed. No backend/schema files, migrations, production database, or provider credentials were changed. Real PayOS/Zalo payment QA was not performed.
- Zalo Mini App Phase 6 buyer post-purchase flows now consume the existing owner-scoped order, download, review, refund and dispute APIs. `/orders` and `/orders/:id` show Vietnamese order status labels, historical snapshots and paid-item actions. Downloads stream through authenticated Nest endpoints; Mini App never receives storage keys or public R2 URLs. Browser downloads use a short-lived Blob URL; Zalo `openWebview` Blob handling remains unverified on real iOS.
- Phase 6 adds buyer refund/dispute status pages, review eligibility/create, refund request form, dispute creation with the existing five-file/10 MB JPG/PNG/WEBP/PDF limits, and private attachment retrieval. Backend eligibility, ownership, duplicate protection, maintenance scopes, R2 cleanup and seller transaction hold/release remain authoritative; no seller/Admin workflow, payment flow, Prisma schema or migration changed.
- Phase 6 verification: Mini App `npm run typecheck`, `npm run build`, and root `git diff --check` passed. Browser simulator and real Zalo iPhone file/document QA were not run; backend integration tests remain dependent on the guarded `_test` database.
- Styling migration: app-owned SCSS/Sass was migrated to Tailwind utilities. `src/css/globals.css` retains only Tailwind layers, root tokens, safe-area helpers, scrollbar behavior, reduced-motion handling and focused ZaUI typography/navigation overrides. `sass` was removed from direct dev dependencies; `vite` may still expose it as an optional peer in the local install.
- Styling verification: Mini App `npm run check:styles`, `npm run typecheck`, `npm run build`, and root `git diff --check` passed. Browser viewport and interaction QA remain manual follow-ups.

### Zalo Mini App ZaUI adoption audit

- Audited against the official Zalo-hosted ZaUI documentation snapshot (`https://mini.zalo.me/zmp-docs/v2.12.0/zaui/`, documentation version `1.11.0`) and the installed `zmp-ui@1.11.14` package typings/runtime artifacts.
- Migrated marketplace search to `Input.Search`, post-purchase review/dispute fields to `Input.TextArea` and `Select`, seller/profile avatars to ZaUI `Avatar` through the documented fallback wrapper, and product detail media to `Swiper` plus `ImageViewer`.
- Product gallery uses an explicit aspect-ratio frame with a full-height ZaUI Swiper chain; only loaded valid images are clickable, failed images are removed from viewer data, viewer indexes map by stable image IDs, and the ImageViewer is mounted outside the clipped gallery frame.
- Kept domain compositions (`ProductCard`, cart/order/refund/dispute cards, `ProductImage`, `StatusBadge`, `EmptyState`, `ErrorState`, skeleton loading) custom where ZaUI has no equivalent or where replacing the composition would change semantics.
- Composed profile navigation sections with ZaUI `List`/`List.Item`; nested native buttons remain for action rows because installed `List.Item` renders a presentational `li` and does not provide keyboard-action semantics.
- No backend/API/business logic or dependency changes. Browser simulator and real Zalo device QA were not available.

### Zalo Mini App Phase 7 production hardening audit

- Mini App production configuration now treats a Vite production bundle as `production` when `VITE_MINI_APP_ENV` is omitted, and rejects missing/invalid, non-HTTPS or localhost API origins at runtime. The standalone CI/build config also fails explicitly when `VITE_MINI_APP_ENV=production` is paired with an unsafe API URL. Local browser development remains opt-in through `import.meta.env.DEV` plus `VITE_ENABLE_DEV_AUTH=true`.
- DevAuth is defense-in-depth isolated: the frontend can select `DevAuthAdapter` only in a dev browser build outside Zalo runtime; the backend registers `DevAuthController` only when `NODE_ENV=development` and returns `404` if the controller is ever reached under another environment. The endpoint accepts no client-selected user, role or password; it uses the server-configured test email.
- `codemarket-zalo-miniapp/.env.example` documents only public placeholders (`APP_ID`, API URL, app name, environment and the default-false DevAuth flag). Backend production CORS examples contain only HTTPS production origins plus Zalo H5; local origins remain limited to non-production configuration. No ignored `.env` secrets were copied or changed.
- `zmp-cli.json` now uses repository-relative metadata (`cwd: .`, project name and `newProject: false`) instead of a developer-specific absolute path, making review/build tooling reproducible.
- Phase 7 source audit confirmed server-side Zalo token verification, httpOnly CodeMarket cookies, backend-only PayOS/R2 secrets, owner-scoped downloads/attachments, maintenance enforcement and safe request logging. No OA messaging/linking implementation or extra Zalo permission declaration exists in this repository; those remain manual console/review work.

### Phase 7 verification and release gates

- Mini App `npm run typecheck` and `npm run build`: passed. A production build with `VITE_MINI_APP_ENV=production` and `http://localhost:3001/api` fails as intended; the same build with an HTTPS non-localhost API origin passes. Targeted production bundle scan found no PayOS/R2/JWT/SMTP/database secrets, DevAuth enable flag, DevAuth endpoint or localhost API URL.
- Backend `npx prisma validate` and `npm run build`: passed. No Prisma schema or migration changed for Phase 7; no production migration or deploy was run.
- Mini App has no `lint` or `test` script in its current package manifest. Sass emitted only the existing legacy JS API deprecation warning. Browser simulator, real iPhone/Zalo authentication, production CORS, PayOS webhook reachability, OA permissions/linking and Zalo review submission remain unverified environment-dependent gates.
- Release sequence remains manual: build with production-injected public API/app configuration, deploy backend/frontend compatibility first, upload the reviewed ZMP bundle, smoke-test auth/cart/checkout/purchases/download/refund/dispute flows, then monitor and retain the previous approved bundle for rollback. No automatic deploy, real payment, OA linking or credential rotation is performed by repository tasks.

### Phase 7 continuation hardening

- Mini App configuration now rejects invalid `VITE_MINI_APP_ENV` values at module/build time. A production Vite build must explicitly resolve to `production` and use an HTTPS, non-localhost API origin; development builds remain available through the normal dev command.
- PayOS checkout navigation rejects credentials-in-URL and unsafe/local payment URLs in production mode. Checkout idempotency attempts retain an in-memory fallback when browser session storage is unavailable and are cleared with Mini App logout/session invalidation to prevent cross-user reuse.
- Continuation verification: Mini App typecheck and production build with `https://api.phodev.xyz/api` passed. Builds with localhost API, invalid environment, or production mode paired with development mode failed as intended. Bundle scan found no PayOS/R2/JWT/SMTP/database secret names with values, DevAuth artifacts, or local endpoints. Backend Prisma validate and build passed.
- Backend focused integration specs could not start because `TEST_DATABASE_URL` was not provided; no fallback to the development database was attempted. Frontend lint remains unavailable without interactive ESLint configuration (`next lint` migration). `npm audit --omit=dev` reports unresolved transitive vulnerabilities (Mini App: 5 moderate; backend: 23 including critical `tar` through bcrypt and high Nodemailer/NestJS chains); upgrades were not applied because available fixes include breaking changes and require compatibility review.
- Remaining release gates are manual/environment-dependent: real iPhone/Zalo auth and permission-denied flows, production CORS/network behavior, PayOS webhook reachability and real payment recovery, secure file/document handling, OA/Mini App Center permissions and verification, policy/reviewer materials, and controlled deployment/review. Phase 7 remains PARTIALLY READY / NOT READY FOR ZALO REVIEW until those gates and dependency decisions are resolved.

### Zalo Mini App Modal / user action audit

- Audited all current Mini App user actions for confirmation, information, Sheet, Snackbar, inline and immediate-action patterns. The source contains no browser-native `window.confirm`, `confirm`, `alert` or `window.alert` calls.
- Added the shared ZaUI-backed `ConfirmModal` for clear-all-cart, final refund request, final dispute submission, logout and final Zalo account linking. API-backed confirmations disable both actions during mutation and close only after success; business/backend rules remain unchanged.
- Kept low-risk interactions immediate: single-item removal, add to cart, search/category/sort, coupon changes, review submit, secure downloads, attachment selection, navigation and PayOS opening. Added success Snackbars to the existing cart, coupon, cart-add and post-purchase action feedback paths.
- No buyer cancel-pending-order, review deletion/edit, persisted attachment deletion or custom permission flow exists in the audited Mini App, so no speculative modal was added. Full action matrix and copy live in `codemarket-zalo-miniapp/MODAL_USER_ACTION_AUDIT.md`.
- Modal phase verification: Mini App `npm run typecheck`, `npm run check:styles` and root `git diff --check` passed. Browser viewport/back-button and real Zalo device QA remain manual release gates; no deploy was run.

### Zalo Mini App PayOS QR payment flow

- Checkout now stays inside the Mini App after creating or reusing a payOS intent. It presents the persisted VietQR payload, amount, transfer description and available bank details; `Mở trang payOS` opens only after an explicit tap.
- The explicit payOS fallback is opened through ZMP `openWebview` in Zalo and is restricted client-side to the HTTPS `pay.payos.vn` host.
- `codemarket-zalo-miniapp/src/components/checkout/payment-qr.tsx` encodes the exact backend-provided `qrCode` locally with `qrcode`; no external QR service or client-side VietQR reconstruction is used.
- `POST /api/payments/orders/:orderId/reconcile` is authenticated, buyer-scoped and throttled. It reads provider status only on the backend, verifies payment-link/order-code/amount mapping and reuses the webhook finalization path. The frontend cannot mark an order paid.
- Client-facing payment/order serialization excludes `intentKey`, `providerData` and `rawWebhook`. Reloading `/checkout?orderId=...` and resuming from payOS restore the existing payment presentation without blindly creating another link.
- Existing cart cleanup, coupon lifecycle, seller wallet/sales, late-payment refund handling, notifications and payment locking remain in the shared finalization path. No Prisma migration was required. Details are in `codemarket-zalo-miniapp/PAYOS_QR_PAYMENT_AUDIT.md`.
- PayOS verification: Mini App typecheck/style check, production build with an HTTPS placeholder API, backend build and root diff check passed. Real Zalo/payOS/webhook and real-money QA remain manual release gates.

### Zalo Mini App user-facing error handling

- The Mini App API client preserves the backend error contract (`statusCode`, optional `code`, and `message: string | string[]`) without exposing transport metadata to UI components.
- `src/services/api/errors.ts` is the single normalization boundary. `getUserFacingErrorMessage()` preserves safe localized 4xx business messages, while normalizing auth, rate-limit, network, timeout, provider and server failures to safe copy; `normalizeApiError()` also provides the display kind for inline-vs-Snackbar decisions.
- 401 responses are handled by the existing auth/session UX and do not create duplicate mutation Snackbars. Initial-load failures use `ErrorState`; mutation failures use the existing ZaUI Snackbar; field-specific coupon/refund/dispute errors remain inline where appropriate.
- 5xx/provider/network responses never expose raw Prisma, SQL, R2/storage, JWT, stack, path, or payment-provider details. Validation arrays are filtered and reduced to safe plain-text messages; error codes are never rendered as user copy.
- Feature fallbacks remain available for unknown/internal failures, while safe backend business messages are preserved for cart, checkout/payment, order, review, refund, dispute, download and seller flows. No business logic or backend contract was changed.

### Zalo Mini App pending payment resume

- Pending orders now expose a primary `Tiếp tục thanh toán` or `Thanh toán lại` action in Order Detail and navigate to the shared durable route `/checkout?orderId=...`; opening Order Detail never creates a PayOS payment.
- The shared Checkout screen resolves payment state from the buyer-owned backend order, does not require the current cart for an existing `orderId`, and keeps the same QR, payment details, status check, payOS link and cancellation behavior for resumed payments.
- PayOS payment presentation remains recoverable from persisted safe fields. Expired links are reconciled with PayOS before retry; an active link is reused, a provider-paid payment finalizes through the existing idempotent path, and a new link is created only after backend-authorized terminal state.
- Backend order/payment serialization exposes only buyer-safe presentation data plus `paymentAction` (`RESUME`/`RETRY`/`NONE`) and `isExpired`; ownership checks, webhook authority, server-side reconciliation, order financial snapshots and coupon lifecycle remain backend-authoritative. No Prisma migration was required.
