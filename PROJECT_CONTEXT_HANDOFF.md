# Project Context Handoff

> Snapshot updated: 2026-08-23 (Asia/Saigon). This document is a source-verified handoff, not an absolute source of truth. The update inspected Git history and the affected source since the previous 2026-08-15 snapshot; it did not run migrations, integration tests, external providers, or browser QA.

## 1. Executive Summary

CodeMarket, branded in the UI as **PHODEV.STORE**, is a Vietnamese marketplace for source code, templates, UI kits, plugins, scripts, and other digital developer products. The repository contains two separately installed npm applications:

- `codemarket-backend/`: NestJS REST API and Socket.IO chat server, backed by Prisma and MySQL.
- `codemarket-frontend/`: Next.js 15 App Router application using React 19, TypeScript, and Tailwind CSS.

The implemented product covers public product discovery, email/password and Google authentication, seller onboarding and product submission, admin moderation, cart/order/payment/download flows, reviews, product reports, disputes, seller wallet/payout operations, announcements, and buyer/seller realtime chat with admin report moderation.

Since the original chat snapshot, the repository added production-grade product coupons and checkout idempotency, durable asynchronous Admin email delivery, product-report notification aggregation/escalation, an Admin action center, public server-first rendering/SEO hardening, product moderation locks, and persistent Maintenance Mode with scheduled `HARD`, `READ_ONLY`, and scoped `PARTIAL` operation. The latest commit is a responsive product-gallery fix; the latest substantial subsystem is Maintenance Mode.

Important snapshot facts:

- Branch: `main`
- HEAD: `dcbe76ed887446ed9663f906b9f1b3d4e733f4ab`
- Tracking: `main...origin/main`, ahead `0`, behind `0`.
- Worktree before this documentation update: clean; no staged, unstaged, or untracked files.
- During the update, a concurrent unstaged wording change appeared in `codemarket-frontend/app/admin/system/page.tsx`; it was not made or altered by this task.
- Backend now has eight MySQL integration suites containing 120 test cases and a guarded `codemarket_test` preparation flow.
- This update modifies only `PROJECT_CONTEXT_HANDOFF.md`.

## 2. Product Purpose

### Problem and audience

The product lets developers buy and sell downloadable digital development assets. The primary users are:

- Buyers (`user` role): browse, buy, download, review, report products, open disputes, and chat with sellers.
- Sellers (`seller` role): manage a storefront and products, receive orders, chat with buyers, see revenue/wallet activity, and request payouts.
- Administrators (`admin` role): moderate users, products, reviews, reports, disputes, chat reports, orders, payouts, seller transactions, announcements, categories, and audit logs.

### Main business workflow

1. A buyer registers and verifies email, or signs in with Google.
2. A buyer browses approved products and adds products to a server-side cart.
3. Checkout creates a pending order and a payOS payment link/QR.
4. A verified payOS webhook, mock payment, or admin manual approval marks the order paid.
5. Payment completion creates per-seller sale transactions and updates seller wallet balances.
6. The buyer can download active source files through a backend ownership check.
7. A buyer can review a purchased product, report a product, or open one dispute per purchased order item.
8. An admin releases pending seller transactions; sellers can then request fixed-amount payouts from available balance.
9. Buyers and sellers can chat about a product; reported conversations can be inspected and locked by admins.

### Important business rules verified from source

- Public catalog/detail queries expose only non-deleted, `approved` products.
- Product prices are constrained by backend configuration and mirrored by frontend public configuration.
- A new product requires a `.zip` or `.rar` source file and starts as `draft`; submission moves it to `pending`; admin approval moves it to `approved`.
- Admin-hidden products cannot be resubmitted or shown by sellers; only Admin restoration releases that moderation lock.
- A cart contains a product at most once. Product coupons are product-scoped, normalized, revalidated at checkout, reserved atomically, and snapshotted into order items.
- Reusing the same checkout idempotency key returns the same compatible order and cannot duplicate coupon/wallet/payment effects.
- Buyers can review only products in their own paid orders and can have at most one non-deleted review per product.
- Downloads require a paid order owned by the current user.
- One buyer/seller/product tuple maps to one chat conversation.
- Chat blocks detected phone numbers, email addresses, external URLs, and named social platforms before persistence.
- A message can be recalled by its sender for 10 minutes and a conversation can have at most three pinned messages.
- Admin chat access is routed through a conversation report; conversation lock/unlock also requires at least one report.
- Hard Maintenance Mode blocks normal HTTP/socket business traffic while preserving authenticated Admin recovery, health/status endpoints, and verified payOS reconciliation. Read-only and partial modes use explicit method/scope policies.
- Admin alert delivery is durable and idempotent; dispute/payout/chat-report/product-report business writes do not wait for SMTP completion.
- A buyer may open one dispute per order item. Closed disputes reject new comments.
- Sale proceeds first become `pending` or `held`; open disputes prevent release.
- Payout amounts are fixed at 50,000, 100,000, 200,000, or 500,000 VND, subject to available balance and a Vietnam-calendar-day limit.

### Documentation versus implementation

`README.md` remains useful for the original marketplace/chat architecture but was not updated for the August coupon, notification, SSR, moderation-lock, or Maintenance Mode series. `codemarket-backend/docs/api-endpoints.md` is materially stale: it describes old category/product routes and local `uploads/files` storage, omits major current domains, and lists endpoints that do not exist. Source code, controllers, Prisma schema, migrations, and integration suites should be preferred.

## 3. Repository Snapshot

### Repository root and workspace model

Repository root: `E:\Project\CodeMarket`

There is no root `package.json`, npm workspace, pnpm workspace, Turborepo, Nx, or other monorepo build orchestrator. Backend and frontend are independent npm projects with their own `package.json` and tracked `package-lock.json` files.

Tracked-file counts at inspection time:

- Repository total: 438
- Backend: 207
- Frontend: 228
- Root files: `.editorconfig`, `README.md`, and `PROJECT_CONTEXT_HANDOFF.md`

Generated/runtime directories are present locally but ignored and were not analyzed as source: backend `node_modules/`, `dist/`, `uploads/`; frontend `node_modules/`, `.next/`; local env files also exist and were deliberately not read.

### Git snapshot

```text
Branch: main
HEAD: dcbe76ed887446ed9663f906b9f1b3d4e733f4ab
HEAD subject: fix(product): hide image gallery thumbnails on mobile
Tracking branch: origin/main (ahead 0, behind 0)
Staged changes at final review: none
Unstaged changes at final review:
  PROJECT_CONTEXT_HANDOFF.md
  codemarket-frontend/app/admin/system/page.tsx
Untracked files at final review: none
```

The seller-navigation and branding/icon changes noted in the old snapshot were subsequently committed. The handoff itself is now tracked. The worktree was clean when this update began; the Admin Maintenance page wording change appeared concurrently during analysis and was preserved untouched.

### Build and infrastructure discovery

- Package manager: npm for both applications.
- Backend build: Nest CLI (`nest build`).
- Frontend build: Next.js (`next build`).
- Database migration system: Prisma Migrate.
- No Dockerfile, Compose file, CI/CD workflow, deployment manifest, Redis config, external queue broker, or infrastructure-as-code file was found. Admin email delivery now uses MySQL as a durable queue with an in-process polling worker.

## 4. Tech Stack

### Frontend

- Next.js `^15.1.6`, App Router.
- React and React DOM `^19.0.0`.
- TypeScript `^5.7.2`, strict mode, `@/*` path alias.
- Tailwind CSS `^3.4.17`, PostCSS, Autoprefixer.
- Socket.IO client `^4.8.3`.
- `lucide-react` icons, `date-fns`, `react-qr-code`, `swiper`, `nextjs-toploader`, `clsx`.
- Native React state/effects/context for state and forms. No React Query, SWR, Redux, Zustand, React Hook Form, or frontend schema-validation library is installed.
- Next Image remote patterns for backend-hosted images and R2 public image hosts.

### Backend

- NestJS `^10.4.15`, Express platform, Swagger/OpenAPI.
- Prisma/Prisma Client `^6.1.0` with MySQL.
- Passport JWT and Nest JWT; bcrypt password hashing.
- `class-validator` and `class-transformer` DTO validation.
- Helmet, global throttling, CORS allowlist, structured Nest logging.
- Socket.IO `^4.8.1` via Nest WebSockets.
- AWS SDK S3 client/presigner for Cloudflare R2-compatible storage.
- `@payos/node` for payOS QR/payment links and webhook verification.
- Nodemailer and HTML email templates.

### External systems

- MySQL database.
- Cloudflare R2/S3-compatible object storage: public image bucket and private source-file bucket.
- payOS payment service.
- Google OAuth endpoints called directly by the auth service.
- SMTP mail server.
- VietQR public bank-list API, called directly from the frontend with a ten-bank fallback list.

### Explicitly absent

No evidence was found for Redis, an external queue broker, a cron scheduler, PostGIS/geospatial processing, maps, server-side media transformation, antivirus scanning, or a dedicated cache service. The Admin notification worker is an in-process poller over MySQL, and maintenance schedules are evaluated at request time.

## 5. Repository Structure

```text
CodeMarket/
├── .editorconfig
├── README.md
├── codemarket-backend/
│   ├── package.json
│   ├── nest-cli.json
│   ├── .env.example
│   ├── docs/api-endpoints.md
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── prisma.config.ts
│   │   ├── seed.ts
│   │   ├── cleanup-invalid-products.ts
│   │   └── migrations/                 # Initial marketplace + chat evolution
│   └── src/
│       ├── main.ts                     # HTTP bootstrap, CORS, security, Swagger
│       ├── app.module.ts               # Root module and global throttling/logging
│       ├── auth/, users/, roles/
│       ├── products/, cart/, orders/, payments/, downloads/
│       ├── seller/, sellers/, wallet/
│       ├── reviews/, reports/, disputes/
│       ├── chat/                       # REST + Socket.IO + moderation data
│       ├── admin/, announcements/, health/
│       ├── storage/                    # Storage interface and R2 driver
│       ├── prisma/
│       ├── common/                     # Guards, decorators, filter, logging, i18n
│       └── mail/templates/
└── codemarket-frontend/
    ├── package.json
    ├── next.config.ts
    ├── middleware.ts
    ├── .env.example
    ├── app/
    │   ├── (public)/                   # Home, catalog, product/shop/policy pages
    │   ├── (auth)/                     # Login/register/verification/reset flows
    │   ├── dashboard/                  # Buyer account, purchases/downloads/reports
    │   ├── seller/                     # Seller center
    │   ├── admin/                      # Admin dashboards and moderation
    │   ├── messages/                   # Buyer chat
    │   ├── cart/, checkout/
    │   ├── layout.tsx
    │   └── globals.css
    ├── components/
    │   ├── auth/, providers/, layout/
    │   ├── product/, seller/, chat/, admin/
    │   ├── marketplace/, announcement/
    │   ├── forms/, common/, ui/, policy/
    │   └── home/
    ├── lib/                            # API clients, state events, constants, SEO
    ├── types/                          # Frontend transport/view types
    ├── utils/
    └── public/
```

Responsibilities:

- Backend domain folders follow Nest module/controller/service/DTO boundaries. Business logic generally lives in services; controllers map HTTP transport, guards, and uploads.
- New backend cross-cutting domains are `coupons/`, `notifications/`, and `maintenance/`; `test/integration/` contains the guarded MySQL suites.
- `prisma/` is the authoritative persistent model and migration history.
- Frontend `app/` owns routing and layout boundaries; interactive behavior is mostly delegated to client pages or `components/`.
- Frontend `lib/` owns API calls and small process-local/event-based state utilities. There is no unified query cache.
- Frontend `types/` duplicates API shapes for the UI; there is no generated shared contract package.
- Frontend maintenance, server-first marketplace, responsive dashboard shell, and Admin action-count helpers now live under `components/maintenance`, `lib/server`, `components/layout`, and `components/admin` respectively.

## 6. System Architecture

```text
Browser
├── Next.js server components
│   └── public API reads for metadata/product/shop pages
├── React client components
│   ├── REST calls with credential cookies
│   ├── AuthProvider / AuthGate
│   ├── cart/chat CustomEvent state
│   └── Socket.IO client (/chat namespace)
│
└── NestJS API (global /api prefix)
    ├── JWT/role/ownership checks
    ├── DTO validation and error translation
    ├── Prisma services ───────────────> MySQL
    ├── StorageService ────────────────> Cloudflare R2
    ├── PaymentsService ───────────────> payOS
    ├── AuthService ───────────────────> Google OAuth
    ├── MailService ───────────────────> SMTP
    └── ChatGateway ───────────────────> Socket.IO rooms/presence
```

The frontend and backend are coupled through handwritten REST types and URL conventions. Auth is cookie-first but the backend JWT strategy also accepts bearer tokens. Realtime chat uses the same access JWT from the `access_token` cookie (or bearer/handshake token fallback).

There is no external queue broker, but Admin email delivery is now durable: domain services enqueue idempotent `AdminNotificationDelivery` rows in MySQL and an in-process polling worker atomically claims, retries, and finalizes them. Seller notification emails and some chat emissions still have independent request-process behavior. Socket presence, socket-event rate limits, the maintenance cache, and the notification worker process are instance-local; database state provides durability but not shared realtime coordination.

## 7. Backend Architecture

### Bootstrap and cross-cutting behavior

`codemarket-backend/src/main.ts`:

- Creates a `NestExpressApplication`.
- Sets global prefix `/api`.
- Trusts one proxy hop, disables `x-powered-by`, and enables Helmet.
- Limits JSON/urlencoded bodies using `JSON_BODY_LIMIT` or `1mb`.
- Parses cookies with custom middleware instead of `cookie-parser`.
- Redirects legacy `/auth/google` requests to the prefixed `/api/auth/google` path.
- Serves a configurable local image directory under `/uploads/images/` as a compatibility path.
- Uses a configured CORS allowlist; production has no fallback origins, development has localhost plus PHODEV defaults.
- Applies a global `ValidationPipe` with whitelist, forbid-non-whitelisted, and transform enabled.
- Applies the global `HttpExceptionFilter`.
- Publishes Swagger at `/api/docs`.

`codemarket-backend/src/app.module.ts` imports all domain modules, including `CouponsModule`, `NotificationsModule`, and `MaintenanceModule`. It registers `ThrottlerGuard` followed by `MaintenanceGuard` as global guards and applies request logging to all routes. There is no global JWT guard; each protected controller explicitly uses guards.

### Auth, users, and roles

Important files:

- `src/auth/auth.controller.ts`
- `src/auth/auth.service.ts`
- `src/auth/auth-cookie.helper.ts`
- `src/auth/strategies/jwt.strategy.ts`
- `src/users/users.service.ts`
- `src/roles/roles.service.ts`

Responsibilities and rules:

- Email/password registration hashes passwords with bcrypt cost 12 and sends an email verification token.
- Login requires an active, email-verified credentials user.
- Google OAuth exchanges the authorization code directly against Google endpoints and creates/links a verified user.
- Access and refresh JWTs are set as `httpOnly` cookies. Production cookies are `secure`, `sameSite=lax`, path `/`, with a configurable domain defaulting to `.phodev.xyz`.
- Refresh tokens are stored only as SHA-256 hashes, rotated on refresh, and revoked on logout/password reset/password change/account block.
- JWT validation reloads the user and role from MySQL on every protected request and rejects blocked or soft-deleted users.
- `RolesService` ensures `user`, `seller`, and `admin` roles during module initialization.

### Products and public sellers

Important files:

- `src/products/products.controller.ts`
- `src/products/products.service.ts`
- `src/sellers/sellers.service.ts`
- `src/seller/seller.service.ts`

Public product queries support keyword, category, price, rating, technology, sort, and pagination. Technology filtering is performed in application memory after fetching all candidates because technologies are stored as JSON. Product details include visible reviews. Public seller pages aggregate approved product count, sales, and average product rating.

Seller product ownership is enforced in `SellerService.findOwnedProduct`. Creation uploads assets before a Prisma transaction and deletes newly uploaded objects on transaction failure. Product lifecycle includes `draft`, `pending`, `approved`, `rejected`, seller `hidden`, and `admin_hidden`. Seller-hidden products can be shown for review, but `admin_hidden` is an authoritative moderation lock: seller show/submit cannot release it, content edits preserve the lock, and only an Admin restore can return it to moderation.

### Cart, orders, payments, and downloads

Important files:

- `src/cart/cart.service.ts`
- `src/orders/orders.service.ts`
- `src/payments/payments.service.ts`
- `src/payments/payos.service.ts`
- `src/downloads/downloads.service.ts`

Each user has one cart with at most one row per product; cart quantity was removed because digital products are single-license line items. Cart additions snapshot the current product price. Buyers can apply one product-scoped coupon per cart item, and order creation revalidates product/coupon rules and calculates authoritative totals from current prices.

Coupons support fixed or percentage discounts, optional minimum amount and percentage cap, global/per-user limits, active windows, public discovery versus private exact-code use, and normalized codes. Checkout reserves capacity atomically, payment consumes reservations, terminal failure releases them, and stale reservations can expire. Order items snapshot coupon code and discount so later coupon edits do not rewrite paid history.

Checkout requires a stable client-generated idempotency key and has a per-user unique checkout key. Duplicate sequential/concurrent attempts reuse the same compatible order; conflicting retries are rejected. payOS payment creation uses a unique intent key/lease and reuses an existing pending checkout link when possible. Webhook verification checks the payOS signature through the SDK and compares payment amount. Paid transitions are guarded inside Prisma transactions to avoid duplicate coupon, sales-count, and wallet effects. Authenticated mock payment and Admin manual approval can also complete orders idempotently.

Downloads are streamed through Nest after a paid-order ownership check. Each successful preparation writes a `Download` audit row and increments product download count. R2 is preferred; local filesystem paths remain as a legacy fallback.

### Wallet and payouts

Important files:

- `src/wallet/wallet.service.ts`
- `src/wallet/wallet.controller.ts`
- `src/wallet/payout.constants.ts`
- `src/wallet/banks.ts`

Payment completion creates an idempotent sale transaction per `(orderItemId, sellerId, sale type)`, applies platform commission, and increments pending/held wallet balance. Admins can hold or release sale transactions. Release is blocked while an open/in-review dispute exists.

Seller payout requests reserve funds logically by summing pending/approved requests. Admin approval does not debit the wallet; `mark-paid` atomically debits available balance, increments withdrawn balance, creates a payout transaction, and sends a seller email. Bank validation accepts only the backend's ten-bank allowlist.

`availableAt` and a configurable hold-day value are recorded, but no background process automatically releases matured transactions.

### Reviews, reports, and disputes

Important files:

- `src/reviews/reviews.service.ts`
- `src/reports/reports.service.ts`
- `src/disputes/disputes.service.ts`

Reviews require a paid purchase and recalculate product average/count after create, hide, show, or delete. Product reports can be created by authenticated users, viewed by their reporter, and processed by admins; an admin can hide a product from the report flow. Disputes require a paid order item, enforce buyer/seller/admin visibility, support chronological comments, and become non-commentable when resolved or rejected.

### Chat

Important files:

- `src/chat/chat.controller.ts`
- `src/chat/chat.service.ts`
- `src/chat/chat.gateway.ts`
- `src/admin/admin.service.ts`

REST owns persistence and upload operations. Socket.IO owns presence, room membership, typing, read events, and fan-out of persisted changes. Conversation and message lists support stable cursor pagination. Unread counts are denormalized on `Conversation` and updated transactionally.

The gateway namespace is `/chat`, with rooms `conversation:{conversationId}` and `user:{userId}`. Presence is derived from an in-memory connection count and `User.lastSeenAt`. REST message creation emits `message:new` and user-specific `conversation:updated` payloads. Read/pin/unpin/recall events update both timeline and conversation list state.

Admin chat reports are the authorization boundary for moderation history. Viewing a report is audit-logged. Admins can search paginated messages, change report status, and lock/unlock the reported conversation. One `OPEN` report per conversation is enforced with nullable unique `openKey`.

### Admin, announcements, and health

`src/admin/admin.service.ts` centralizes user/product/category/order/review/report/chat/audit moderation, action counts, and manual order approval. It is a large cross-domain service (1,931 lines) and directly performs many Prisma operations and notification flows.

Announcements have public active-window reads and admin CRUD/toggle operations. Health routes provide liveness plus database readiness. The health payload reports whether payOS config is present, but readiness becomes unhealthy only when the database check fails; R2, SMTP, Google, and payOS connectivity are not probed.

The Admin API also exposes `/api/admin/action-counts`, which counts actionable payouts, disputes, product reports, chat reports, pending products, and total work. The frontend action center and sidebar badges refetch authoritative counts after mutations instead of applying optimistic decrements.

### Admin notification delivery

`NotificationsModule` owns a MySQL-backed delivery queue and an in-process polling worker. `AdminNotificationService` validates payloads, deduplicates on `idempotencyKey`, records `PENDING`/`SKIPPED`/`FAILED`, and returns after durable enqueue instead of waiting for SMTP. The worker claims rows atomically, recovers stale `PROCESSING` leases, applies configured retry backoff/max attempts/concurrency, and marks terminal `SENT`, `FAILED`, or `SKIPPED` outcomes.

High-priority Admin email wiring exists for new disputes, payout requests, and conversation reports. Product reports are grouped into active `ProductReportIncident` rows: the first report may queue an alert, subsequent reports are cooled down, and high-risk reasons or a configurable active-report threshold queue one idempotent escalation. Business records remain committed when email enqueue/delivery fails.

### Maintenance Mode

`MaintenanceSetting` is a persistent singleton. Effective state is derived at request time from configured mode and UTC `startsAt`/`endsAt`; no cron job is required. Modes are `OFF`, `HARD`, `READ_ONLY`, and `PARTIAL`; partial mode can block `CHECKOUT`, `CHAT`, `UPLOADS`, `SELLER_OPERATIONS`, `REVIEWS_REPORTS`, and `DOWNLOADS`.

`MaintenanceGuard` is a global default-deny guard after throttling. Explicit metadata allows only critical system/auth/payment recovery routes; Admin-only route metadata bypasses maintenance but not JWT/role guards. `HARD` blocks non-Admin traffic, `READ_ONLY` permits safe reads and selected recovery handlers, and `PARTIAL` blocks only matching route scopes. Health, `/api/system/status`, Admin recovery, and the verified payOS webhook remain reachable. Failures reading maintenance state fail open. A per-instance 3-second default cache reduces DB reads, so separate instances may be stale for at most the configured TTL.

The chat gateway independently enforces the same policy for new and existing sockets, including write/interactive event blocking in read-only/partial chat modes. Maintenance errors preserve structured mode/scope metadata through the HTTP exception filter and socket error payloads.

## 8. Frontend Architecture

### App Router and rendering boundaries

The frontend uses Next.js App Router. Root layout installs Plus Jakarta Sans, global metadata, the top loader, `AuthProvider`, `ChatSocketProvider`, announcement popup, and an `ApplicationShell` that owns the header, global maintenance banner, main content, and footer.

Public home/catalog/category/product/seller pages are server-first for initial marketplace data and metadata, with client components retained for filters and interactive actions. Public requests use `cache: "no-store"`, typed error handling, dedicated loading/error boundaries, JSON-LD, canonical metadata, robots, and dynamic sitemap generation. Most authenticated pages remain client components that load data in `useEffect`; private cart/checkout layouts use `AuthGate` in addition to middleware. Some route files are server wrappers around reusable client components, especially chat and dispute pages.

### Route inventory

Public:

- `/`, `/products`, `/products/[slug]`, `/categories/[slug]`, `/sellers/[slug]`
- `/become-seller`
- `/terms`, `/privacy`, `/refund-policy`, `/seller-policy`

Authentication:

- `/login`, `/register`, `/forgot-password`, `/reset-password`
- `/verify-email`, `/resend-verification-email`, `/auth/callback`

Buyer/account:

- `/cart`, `/checkout`, `/checkout/success`, `/checkout/cancel`
- `/dashboard`, `/dashboard/purchases`, `/dashboard/downloads`
- `/dashboard/reports`, `/dashboard/reports/[id]`
- `/dashboard/disputes`, `/dashboard/disputes/[id]`
- `/messages`, `/messages/[conversationId]`

Seller:

- `/seller`, `/seller/profile`
- `/seller/products`, `/seller/products/create`, `/seller/products/[id]/edit`
- `/seller/orders`, `/seller/orders/[id]`, `/seller/revenue`
- `/seller/wallet`, `/seller/payouts`, `/seller/payout-method`
- `/seller/disputes`, `/seller/disputes/[id]`
- `/seller/messages`, `/seller/messages/[conversationId]`, `/seller/quick-replies`

Admin:

- `/admin`, `/admin/users`, `/admin/products`, `/admin/categories`
- `/admin/orders`, `/admin/reviews`, `/admin/reports`, `/admin/reports/[id]`
- `/admin/disputes`, `/admin/disputes/[id]`
- `/admin/chat-reports`, `/admin/chat-reports/[reportId]`
- `/admin/audit-logs`, `/admin/announcements`
- `/admin/payouts`, `/admin/payouts/[id]`, `/admin/seller-transactions`
- `/admin/system`

System:

- `/maintenance`

### API and state model

`lib/api.ts` is the shared JSON client. It sends credential cookies, attempts one `/auth/refresh` on 401, retries, maps backend error `message` into typed errors, and redirects blocked sessions to login. Structured `MAINTENANCE_MODE` errors retain mode/scope context: only `HARD` redirects to `/maintenance`; read-only/partial errors stay in the current UI as actionable errors.

Feature clients:

- `lib/auth.ts`: auth actions.
- `lib/products.ts`, `lib/sellers.ts`: public discovery.
- `lib/commerce.ts`: cart/coupon/order/payment/download with checkout idempotency keys.
- `lib/seller.ts`: seller multipart and JSON actions.
- `lib/admin.ts`: admin endpoints.
- `lib/marketplace.ts`: reports/disputes.
- `lib/chat.ts`: chat REST, XHR upload progress, and request deduplication.

There is no normalized query cache. Each page owns loading/error/data state. Cart count is synchronized with a module cache plus `codemarket:cart-changed` browser events. Chat unread state uses `codemarket:chat-unread-changed` events plus Socket.IO `conversation:updated`.

Multipart seller methods and download use raw `fetch`; unlike `apiRequest`, most do not automatically refresh an expired access cookie. Chat multipart upload implements its own refresh-and-retry path.

### Auth boundaries

- `middleware.ts` decodes the access JWT payload to redirect unauthenticated dashboard/messages/seller/cart/checkout routes and non-admin users away from admin routes. It also performs a short-timeout public status check and redirects only effective `HARD` maintenance to `/maintenance`. It does not verify JWT signatures and is only a navigation optimization.
- `AuthProvider` calls `/auth/me` and owns the current user.
- `AuthGate` handles client redirects and optional role/profile constraints.
- Backend JWT, role, participant, and ownership checks remain the security authority.
- Private routes receive `X-Robots-Tag: noindex, nofollow`; layouts also export no-index metadata.

### Major feature data flows

#### Product discovery

`ProductCatalog` receives server-fetched products/categories for the current URL state; client interactions update query parameters and let the server route provide the next result set. Shared filter parsing/serialization lives in `lib/product-filters.ts`. Product detail is server-rendered from the API and includes JSON-LD, related products, public coupons, review UI, cart/chat/report actions, seller information, and responsive fullscreen image viewing.

#### Seller product editor

`components/seller/seller-product-form.tsx` loads categories/product state, performs native client validation, previews selected images, enforces configured counts/sizes, and submits a single multipart request for product fields/source/images. Existing images can be deleted through separate API calls. The seller list reloads after submit/hide/show/delete actions.

#### Checkout

The cart supports applying/removing per-product coupon codes and shows recalculated minimum/cap/discount errors. Checkout persists a logical attempt with a browser-generated idempotency key, creates/reuses the order and payOS intent, renders QR/checkout URL, polls order status, and redirects or updates state after payment. The current UI does not invoke the mock-payment client helper.

#### Chat

`ChatSocketProvider` opens one authenticated socket for a signed-in user. `ConversationList` cursor-loads conversations and merges socket updates. `ChatRoom` loads newest messages, loads older pages on demand, reconciles REST and realtime results by message ID, handles read/pin/unpin/recall/typing/presence/report flows, and supports retryable multi-image XHR upload progress. Pinned messages have a separate endpoint/hook so they remain visible even when absent from the loaded timeline.

### UI conventions

The visual system is Neo Brutalism: 2px black borders, hard offset shadows, uppercase heavy typography, and semantic CSS/Tailwind tokens (`acid`, `punch`, `cyber`, `grass`, `paper`, `surface`). Shared primitives live in `components/ui`; shared loading/error/empty components live in `components/common` and `components/admin`.

Admin and seller areas share a responsive `DashboardLayoutShell` with mobile drawers. The Admin shell includes authoritative action-count badges and maintenance state; the seller product UI includes coupon management. Maintenance UI uses centralized Vietnamese mode/scope labels so backend enums are never rendered raw.

## 9. Domain / Feature Inventory

| Domain | Backend | Frontend | Status from source |
| --- | --- | --- | --- |
| Auth/email verification/password reset/Google | `auth`, `users`, `roles` | `(auth)`, `AuthProvider` | Implemented |
| Public catalog/categories/shops | `products`, `sellers` | public routes, product components | Implemented |
| Seller onboarding/profile | `seller` | `/become-seller`, `/seller/profile` | Implemented, but seller status moderation is not enforced |
| Product asset management/moderation | `seller`, `admin`, `storage` | seller form/list, admin products | Implemented |
| Cart/orders | `cart`, `orders` | cart/checkout/purchases | Implemented |
| payOS payment | `payments` | checkout | Implemented; runtime provider unverified |
| Mock payment | `payments` | helper only | Backend implemented; not used by checkout UI |
| Protected downloads | `downloads`, `storage` | dashboard downloads | Implemented |
| Reviews | `reviews`, `admin` | review panel, admin reviews | Implemented |
| Product reports | `reports` | buyer/admin report pages | Implemented |
| Disputes/comments | `disputes` | shared buyer/seller/admin pages | Implemented |
| Wallet/seller transactions | `wallet` | seller wallet/admin transactions | Implemented; release is manual |
| Payouts/bank method | `wallet` | seller/admin payout pages | Implemented; payment execution is manual |
| Announcements | `announcements` | popup/admin announcements | Implemented |
| Audit logs | `admin` and domain services | admin audit page | Implemented |
| Realtime chat | `chat`, admin moderation | chat components/routes | Implemented; manual QA still needed |
| Product coupons | `coupons`, cart/order/payment integration | seller coupon editor, product/cart/checkout UI | Implemented with reservation/consumption lifecycle and MySQL integration coverage |
| Checkout/payment idempotency | order checkout keys, payment intent leases | persisted browser checkout attempt | Implemented |
| Admin email notifications | durable DB queue/worker, report aggregation | action links into Admin UI | Implemented for dispute, payout, chat report, and product report events |
| Admin action center | `/admin/action-counts` | dashboard cards and sidebar badges | Implemented |
| Maintenance Mode | persistent setting, global HTTP guard, socket enforcement | `/maintenance`, `/admin/system`, global banner/middleware | Implemented with scheduled hard/read-only/partial modes |
| Public SSR/SEO | public API services and error semantics | server-first routes, loading/error boundaries, metadata/JSON-LD/sitemap | Implemented |
| VNPay/MoMo/PayPal | enum/UI labels only | status labels only | Not implemented |
| Refund/cancel processing | enum/status display only | filters/labels | No business workflow found |

## 10. API Architecture

All HTTP routes are under `/api`. Swagger is `/api/docs`. The following inventory is verified from controllers; grouped rows compress related CRUD endpoints without inventing routes.

| Method | Endpoint | Auth | Purpose / handler area |
| --- | --- | --- | --- |
| GET | `/api` | Public | Basic hello endpoint |
| GET | `/api/health`, `/api/health/live`, `/api/health/ready` | Public | Health and database readiness; allowed during maintenance |
| GET | `/api/system/status` | Public | Effective/configured maintenance status, no-store |
| GET/PUT | `/api/admin/system/maintenance` | Admin | Read/update maintenance mode, schedule, message, and scopes |
| POST | `/api/auth/register`, `/login`, `/logout`, `/refresh` | Mixed | Credentials auth and token lifecycle |
| GET | `/api/auth/me` | JWT | Current user |
| PATCH | `/api/auth/change-password` | JWT | Password change and refresh revocation |
| POST | `/api/auth/forgot-password`, `/reset-password`, `/verify-email`, `/resend-verification-email` | Public, throttled where sensitive | Account recovery/verification |
| GET | `/api/auth/google`, `/google/callback` | Public | Google OAuth redirect/callback |
| GET/PATCH | `/api/users/me` | JWT | Current profile read/update |
| GET | `/api/roles` | Admin | Role list |
| GET | `/api/products`, `/products/categories`, `/products/:slug` | Public | Catalog, categories, product detail |
| GET | `/api/sellers/:slug`, `/sellers/:slug/products` | Public | Public seller shop |
| GET | `/api/products/:productId/reviews` | Public | Visible reviews |
| GET/POST | `/api/products/:productId/reviews/eligibility`, `/reviews` | JWT | Purchase eligibility and review creation |
| GET/POST/DELETE | `/api/cart`, `/cart/items`, `/cart/items/:itemId` | JWT | Server cart; one item per digital product |
| POST/DELETE | `/api/cart/items/:itemId/coupon` | JWT | Apply/remove a product coupon |
| GET/POST/PATCH/DELETE | `/api/seller/products/:productId/coupons...` | Seller/admin + ownership | List/create/update/disable product coupons |
| POST/GET | `/api/orders`, `/orders/:id` | JWT/owner | Create/list/detail orders |
| GET | `/api/orders/seller`, `/orders/admin/all` | Seller or admin | Role-scoped order lists |
| POST | `/api/payments/payos/create` | JWT/owner | Create payment link |
| POST | `/api/payments/payos/webhook` | Public + provider signature | Complete payOS payment |
| POST | `/api/payments/mock` | JWT/owner | Simulated payment |
| GET | `/api/payments/orders/:orderId/status`, `/payments/:id`, `/orders/:orderId/payments` | JWT/owner or admin | Payment reads |
| GET | `/api/downloads`, `/downloads/products/:productId` | JWT/buyer | Purchased products/files |
| GET | `/api/downloads/files/:productFileId` | JWT/buyer | Stream protected source file |
| POST/PATCH/GET | `/api/seller/become`, `/seller/profile`, `/seller/profile/avatar` | JWT; user allowed only for become | Seller onboarding/profile |
| GET/POST/PATCH/DELETE | `/api/seller/products...` | Seller/admin + ownership | Seller product CRUD/lifecycle/assets |
| GET | `/api/seller/orders`, `/seller/orders/:id`, `/seller/revenue`, `/seller/reviews` | Seller/admin + profile | Seller commerce views |
| GET/PATCH | `/api/seller/wallet`, `/wallet/transactions`, `/payout-method` | Seller/admin + profile | Wallet and bank method |
| GET/POST | `/api/seller/payouts`, `/payouts/limits` | Seller/admin + profile | Seller payout requests |
| GET/PATCH/POST | `/api/admin/payouts...` | Admin | Payout approval/rejection/paid |
| GET/POST/PATCH | `/api/admin/seller-transactions/pending`, `/:id/release`, `/:id/hold` | Admin | Sale balance transitions |
| POST/GET/PATCH | `/api/products/:productId/reports`, `/reports/my...`, `/reports/admin...` | JWT; admin on admin paths | Product reports |
| POST/GET | `/api/disputes`, `/disputes/:id`, `/:id/comments` | JWT + participant checks | Base dispute API |
| GET/POST | `/api/me/disputes...`, `/seller/disputes...`, `/admin/disputes...` | Buyer/seller/admin | Role-oriented aliases and comments |
| PATCH | `/api/admin/disputes/:id/status` | Admin | Resolve/reject dispute |
| GET/POST | `/api/chat/conversations`, `/unread-count` | JWT/participant | Chat list/create/unread |
| GET | `/api/chat/conversations/:id`, `/:id/pinned` | JWT/participant | Message history/pinned messages |
| POST/PATCH | `/api/chat/messages`, `/messages/read`, `/messages/:id/revoke|pin|unpin` | JWT/participant | Message state |
| GET/POST/PATCH/DELETE | `/api/chat/quick-replies...` | JWT + seller profile | Seller canned replies |
| POST | `/api/chat/report` | JWT/participant | Open chat report |
| GET/PATCH | `/api/admin/chat-reports...`, `/admin/chat/conversations/:id/lock|unlock` | Admin | Chat moderation |
| GET/PATCH | `/api/admin/users...` | Admin | User moderation |
| GET | `/api/admin/action-counts` | Admin | Authoritative actionable queue counts |
| GET/PATCH/DELETE | `/api/admin/products...` | Admin | Product moderation |
| GET/POST/PATCH/DELETE | `/api/admin/categories...` | Admin | Category management |
| GET/POST | `/api/admin/orders...`, `/orders/:id/manual-approve` | Admin | Order list/detail/manual approval |
| GET/PATCH/DELETE | `/api/admin/reviews...` | Admin | Review moderation |
| GET | `/api/admin/reports`, `/audit-logs...` | Admin | Dashboard metrics/audit trail |
| GET/POST/PATCH/DELETE | `/api/admin/announcements...` | Admin | Announcement management |
| GET | `/api/announcements/active` | Public | Active announcements |

The global maintenance guard applies to these routes before their controller guards. `@AllowDuringMaintenance`, `@AllowDuringReadOnly`, and `@MaintenanceScopes(...)` provide explicit policy metadata; bypassing maintenance never bypasses authentication, role checks, ownership checks, throttling, or payOS signature verification.

Socket.IO `/chat` events:

- Client to server: `joinConversation`, `leaveConversation`, `markRead`, `typing`.
- Server to client: `joinedConversation`, `message:new`, `message:read`, `message:pinned`, `message:unpinned`, `message:revoked`, `conversation:updated`, `userTyping`, `online`, `offline`, `socketError`.

## 11. Database Model

### Engine and ORM

Prisma targets MySQL using `DATABASE_URL`. The schema has 36 models and 24 enums. IDs are generally CUID strings. Money is stored as `Decimal(12,2)` and serialized to numbers at service boundaries. Most entities have `createdAt`/`updatedAt`; many marketplace records also use nullable `deletedAt` soft deletion.

### Relationship overview

```text
Role -> User
User
├── 0..1 SellerProfile
├── 0..1 Cart -> CartItem -> Product
├── Orders -> OrderItem -> Product + SellerProfile
├── Payments, Downloads, Reviews, ProductReports
├── buyer Disputes -> DisputeComment
├── buyer Conversations -> Messages + ConversationReports
└── RefreshToken / PasswordResetToken / EmailVerificationToken

SellerProfile
├── Products -> ProductImage + ProductFile
├── OrderItems / ProductReports / Disputes
├── 0..1 SellerWallet -> SellerTransaction + PayoutRequest
├── 0..1 SellerPayoutMethod
├── Conversations
└── QuickReplies

Product
├── Category
├── Reviews / Reports / Downloads / Disputes
└── Conversations (buyer-seller-product unique)
```

### Constraints and ownership

New relationships since the previous snapshot connect products, cart items, order items, orders, users, and coupons through `Coupon`, `CouponRedemption`, and `CouponUserUsage`. Product reports can belong to an aggregating `ProductReportIncident`. System-level persistence now includes the singleton `MaintenanceSetting` and durable `AdminNotificationDelivery` queue.

- Unique user email/username/Google ID.
- One seller profile, cart, wallet, and payout method per owner.
- Unique seller shop name/slug and product/category slug.
- One cart row per product.
- One review per user/product; deleted reviews can be revived.
- One dispute per order-item/buyer.
- One conversation per buyer/seller/product.
- One sale transaction per order-item/seller/type.
- One checkout attempt per `(userId, checkoutKey)` and one payment intent per unique intent key.
- One coupon per `(productId, code)`, one redemption per order item, and one usage counter per coupon/user.
- `AdminNotificationDelivery.idempotencyKey` is unique; worker indexes cover pending/retry scans.
- `ProductReportIncident.activeKey` is nullable-unique to serialize one active incident per product.
- Nullable unique `ConversationReport.openKey` enforces one currently open report per conversation.
- Chat indexes support participant list ordering and cursor pagination.

### Migrations

- `20260604101147_init`: entire original marketplace schema.
- `20260630153000_add_chat`: conversations, messages, reports.
- `20260630170000_add_chat_moderation_lock`: admin lock metadata.
- `20260701090000_add_message_recall`: recall fields.
- `20260701110000_add_message_read_pin`: read/pin fields.
- `20260701120000_add_quick_replies`: seller quick replies.
- `20260701130000_add_message_conversation_created_at_index`: chat index.
- `20260702100000_chat_production_readiness`: last-seen and pinned index.
- `20260704120000_chat_pagination_report_guards`: stable pagination indexes and open-report key.
- `20260705100000_add_chat_message_image_meta`: multi-image JSON metadata.
- `20260706110000_cleanup_duplicate_open_chat_reports`: moves duplicate open reports to processing.
- `20260815090000_remove_cart_item_quantity`: removes cart quantity for single-license digital products.
- `20260815100000_add_product_coupons`: adds product-scoped coupons, snapshots, redemptions, and usage counters.
- `20260820100000_add_checkout_idempotency`: adds order checkout keys and payment intent keys.
- `20260821090000_add_admin_notification_deliveries`: introduces durable Admin delivery rows.
- `20260822100000_add_product_report_incidents`: adds report aggregation incidents.
- `20260822210000_async_admin_notification_delivery`: adds retry/lease columns and worker scan index.
- `20260822220000_add_admin_hidden_product_status`: separates seller-hidden from Admin moderation locks.
- `20260822230000_add_maintenance_settings`: adds persistent maintenance settings.
- `20260823010000_advanced_maintenance_modes`: adds mode enum and blocked scopes while preserving prior enabled state.

Whether these migrations have been applied to any actual database was not determined from repository evidence.

## 12. Authentication & Authorization

### Login/session mechanism

- Credentials: bcrypt password hash, email verification required.
- Google: authorization-code exchange implemented directly in `AuthService`.
- Session: access JWT + rotating refresh JWT.
- Primary transport: `access_token` and `refresh_token` httpOnly cookies.
- Secondary backend support: bearer access token; refresh token can also be supplied in a request DTO.
- Refresh token persistence: SHA-256 hash only, with expiry and revocation fields.

### Backend authorization

- `JwtAuthGuard`: authenticates JWT and reloads current user status/role.
- `RolesGuard` + `@Roles`: controller/handler role allowlists.
- Service-level ownership checks protect seller products, orders, payments, downloads, reports, disputes, and conversations.
- Admin controllers are class-level admin-only except the explicit seller onboarding handler override in `SellerController`.
- Blocking a user revokes refresh tokens; old access tokens are also rejected because JWT validation reloads status.

### Frontend protection

- Middleware provides early route redirects based on token claims.
- `AuthGate` verifies the real current user through `/auth/me` and redirects by role/profile.
- Seller layout requires a seller profile, but does not itself require the `seller` role; backend role guards enforce seller APIs.

### Security-sensitive observations

- JWT access/refresh secrets have unsafe development-style code fallbacks; production must provide strong configured secrets.
- `/api/payments/mock` has no environment restriction and is available to any authenticated order owner.
- The payOS webhook controller accepts `any`, but the payOS SDK performs signature verification before state change.
- Contact/link blocking is heuristic and should not be treated as a complete abuse-prevention system.
- No CSRF token mechanism was found; cookie `sameSite=lax`, CORS allowlisting, and JSON/multipart request behavior are the current defenses.

## 13. Geospatial / Mapping Architecture

Not applicable. No map library, GeoJSON, geometry model, PostGIS, spatial query, or coordinate-processing implementation was found.

## 14. File / Media / Storage Architecture

### Storage boundary

`StorageService` delegates to the only supported driver, `R2StorageDriver`. The driver uses S3-compatible put/get/delete operations. Public images store a permanent URL derived from `R2_PUBLIC_IMAGES_URL`; private source files store bucket/key metadata and are streamed through the backend.

### Upload rules

| Asset | Allowed types | Default limit | Storage |
| --- | --- | --- | --- |
| Product demo image | JPG/JPEG, PNG, WEBP | 2 MB each; max 11/product | Public image bucket |
| Seller avatar | JPG/JPEG, PNG, WEBP | 2 MB | Public image bucket |
| Product source | ZIP, RAR | 50 MB | Private file bucket |
| Chat image | JPG/JPEG, PNG, WEBP | 5 MB each; max 10/message | Public image bucket |

Limits for product assets are configurable; chat limits are constants in controller/service. Files are buffered by Multer interceptors before upload; no streaming upload, content scanning, archive inspection, or image processing was found.

### Lifecycle behavior

- Failed product/chat persistence cleans up objects uploaded during that request.
- Explicit product-image deletion deletes the R2 object after removing the DB row.
- Product soft deletion does not delete images/source objects.
- Replacing a source during product update marks prior DB files inactive but does not delete their R2 objects.
- The standalone source upload endpoint creates another active file and does not deactivate prior files.
- Recalled chat messages hide content/images from serialization but retain stored object metadata and the R2 objects.
- A signed-download helper exists, but current download flow streams private files through Nest.

## 15. Core Business Workflows

### Purchase and payment

```text
Product action / cart page
-> Cart API validates approved product
-> Checkout creates Order + OrderItems from cart
-> payOS link/QR is created
-> signed payOS webhook (or mock/admin approval)
-> guarded Prisma transaction marks payment/order paid
-> product sales counters increment
-> SellerTransaction rows and wallet pending/held balances update
-> cart items are cleared
-> seller notification email is attempted
-> checkout polling observes paid state
```

### Seller product submission

```text
SellerProductForm native validation/previews
-> multipart seller API
-> backend DTO + price/file validation
-> R2 public images/private source upload
-> Prisma transaction creates product/file/image metadata
-> draft product appears in seller list
-> seller submits -> pending
-> admin approves/rejects
-> approved product becomes public
```

### Download

```text
Buyer dashboard
-> list paid order products and active files
-> GET protected file endpoint
-> backend rechecks paid order ownership
-> Download row + product counter transaction
-> R2 object streamed through Nest
-> browser Blob/file download
```

### Wallet and payout

```text
Paid order item
-> commission calculation
-> idempotent sale transaction
-> wallet pending or held balance
-> admin verifies no open dispute and releases transaction
-> available balance
-> seller selects allowed amount and bank method
-> payout request pending
-> admin approves
-> admin marks paid
-> atomic wallet debit + payout transaction + email
```

### Chat and moderation

```text
Buyer product page creates/gets conversation
-> ChatRoom loads REST history + pinned messages
-> user sends text/images
-> backend participant/lock/content/file validation
-> R2 upload + Prisma message/unread transaction
-> REST response reconciled locally
-> gateway emits message and conversation snapshots
-> participant reads/types/pins/recalls via REST/socket events
-> participant may create one open report
-> admin views audited history, resolves report, or locks chat
```

### Dispute

```text
Paid purchase item
-> buyer submits reason/description
-> backend verifies ownership, paid state, uniqueness
-> Dispute + initial buyer comment
-> buyer/seller/admin participant-scoped pages
-> comments while open/in_review
-> admin resolves or rejects + audit log
-> open disputes block wallet transaction release
```

## 16. Error Handling

Backend `HttpExceptionFilter` catches all errors and returns:

```json
{
  "success": false,
  "statusCode": 400,
  "code": "OPTIONAL_MACHINE_CODE",
  "maintenance": { "mode": "READ_ONLY", "scope": "CHECKOUT" },
  "message": "localized message or message list",
  "path": "/api/...",
  "timestamp": "ISO-8601"
}
```

It translates common English/class-validator/Prisma/storage/auth errors into Vietnamese, logs 5xx at error level and 4xx at warning level, and avoids logging request bodies/headers. Request logging generates or propagates an `x-request-id`, returns it as a response header, and logs method, URL, status, duration, user ID, and role.

`code` and `maintenance` are conditional fields; they are included for structured maintenance failures rather than all errors. The response body does not include request ID. Frontend `apiRequest` generally throws typed `ApiError`/`MaintenanceModeError` instances and pages map them to toast/error/empty components. Raw multipart/download clients implement similar parsing independently, creating some inconsistency in refresh and error behavior. Socket maintenance errors include mode/scope context.

## 17. Environment & Configuration

Actual `.env`, `.env.local`, and `.env.development` files were not read. Names below come from `.env.example` and source references only.

### Backend variables

| Variable(s) | Purpose | Required status from code |
| --- | --- | --- |
| `NODE_ENV`, `PORT` | Runtime mode/HTTP port | Optional defaults |
| `DATABASE_URL` | Prisma MySQL connection | Required by Prisma |
| `FRONTEND_URL`, `BACKEND_URL` | Links, redirects, origins | Frontend URL has environment fallback; backend URL mostly documentation |
| `ALLOWED_ORIGINS`, `CORS_ORIGIN` | HTTP/socket CORS allowlist | Production should configure at least one |
| `COOKIE_DOMAIN` | Shared production cookie domain | Optional; hardcoded PHODEV fallback |
| `APP_NAME`, `MAIL_FROM` | Email branding/from | Optional/config-dependent |
| `ADMIN_NOTIFICATION_EMAIL` | Admin email recipient | Missing/invalid values produce durable `SKIPPED` deliveries |
| `ADMIN_NOTIFICATION_WORKER_ENABLED`, `ADMIN_NOTIFICATION_POLL_INTERVAL_MS`, `ADMIN_NOTIFICATION_BATCH_SIZE`, `ADMIN_NOTIFICATION_WORKER_CONCURRENCY` | Delivery worker activation and polling | Documented defaults in `.env.example` |
| `ADMIN_NOTIFICATION_MAX_ATTEMPTS`, `ADMIN_NOTIFICATION_RETRY_BACKOFF_MS`, `ADMIN_NOTIFICATION_LOCK_TIMEOUT_MS` | Retry/lease policy | Documented defaults in `.env.example` |
| `ADMIN_PRODUCT_REPORT_COOLDOWN_MINUTES`, `ADMIN_PRODUCT_REPORT_ESCALATION_THRESHOLD` | Product-report notification aggregation | Optional documented defaults |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | JWT signing | Operationally required; unsafe code fallbacks exist |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Token/cookie lifetime | Optional defaults |
| `PASSWORD_RESET_EXPIRES_IN`, `EMAIL_VERIFICATION_EXPIRES_IN` | Token expiry | Optional defaults |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Email transport | Required for actual email delivery |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Google OAuth | Required only for Google login |
| `UPLOAD_DRIVER` | Storage driver selector | Optional default `r2`; no other driver supported |
| `R2_ACCOUNT_ID`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | R2 client | Required when storage is used; endpoint may derive from account ID |
| `R2_IMAGES_BUCKET`, `R2_FILES_BUCKET`, `R2_PUBLIC_IMAGES_URL` | Bucket names/public URL | Bucket defaults exist; public URL required for public images |
| `R2_SIGNED_URL_EXPIRES_IN` | Signed URL duration | Optional; helper currently unused by download flow |
| `MAX_IMAGE_SIZE_MB`, `MAX_PRODUCT_IMAGES`, `MAX_SOURCE_FILE_SIZE_MB` | Product/avatar upload limits | Optional defaults |
| `MIN_PRODUCT_PRICE`, `MAX_PRODUCT_PRICE` | Product price rules | Optional defaults |
| `SELLER_DAILY_PAYOUT_LIMIT` | Per-Vietnam-day payout cap | Optional default |
| `PLATFORM_COMMISSION_RATE`, `PLATFORM_FEE_RATE` | Commission; first name preferred | Optional default 10 |
| `SELLER_TRANSACTION_HOLD_DAYS` | Recorded sale availability date | Optional default 7; absent from `.env.example` |
| `COUPON_RESERVATION_MINUTES` | Coupon reservation expiry | Optional source default; absent from `.env.example` |
| `PAYOS_INTENT_LEASE_SECONDS` | Payment-intent creation lease | Optional source default; absent from `.env.example` |
| `MAINTENANCE_CACHE_TTL_MS` | Per-instance maintenance cache duration | Optional documented default 3000 ms |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | payOS SDK | Required for payOS use |
| `PAYOS_RETURN_URL`, `PAYOS_CANCEL_URL` | Browser return/cancel | Optional derived defaults |
| `JSON_BODY_LIMIT` | Express JSON/urlencoded limit | Optional default `1mb`; absent from `.env.example` |
| `UPLOAD_IMAGE_DIR` | Legacy static image directory | Optional; absent from `.env.example` |

`PLATFORM_FEE_RATE`, `SELLER_TRANSACTION_HOLD_DAYS`, `COUPON_RESERVATION_MINUTES`, `PAYOS_INTENT_LEASE_SECONDS`, `JSON_BODY_LIMIT`, and `UPLOAD_IMAGE_DIR` are referenced in code but missing from the backend example file.

### Frontend variables

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_APP_NAME`
- `NEXT_PUBLIC_SITE_NAME`
- `NEXT_PUBLIC_TELEGRAM_SUPPORT_URL`
- `NEXT_PUBLIC_TELEGRAM_SUPPORT_USERNAME`
- `NEXT_PUBLIC_SITE_DESCRIPTION`
- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_DEFAULT_OG_IMAGE`
- `NEXT_PUBLIC_R2_PUBLIC_IMAGES_URL`
- `NEXT_PUBLIC_MIN_PRODUCT_PRICE`
- `NEXT_PUBLIC_MAX_PRODUCT_PRICE`
- `NEXT_PUBLIC_MAX_SOURCE_FILE_SIZE_MB`
- `NEXT_PUBLIC_MAX_IMAGE_SIZE_MB`
- `NEXT_PUBLIC_MAX_PRODUCT_IMAGES`

These control API/socket origin, SEO/branding, image hosts, and mirrored client validation. Backend values remain authoritative.

## 18. Testing & Verification

### Test inventory

- Backend: eight Jest/MySQL integration suites with 120 `it(...)` cases.
- Covered areas: coupon/payment lifecycle and concurrency, Admin notification queue/worker and event wiring, product-report aggregation, Admin action counts, product moderation locks, HTTP Maintenance Mode, and WebSocket maintenance enforcement.
- Test setup requires `TEST_DATABASE_URL` using MySQL and a database name ending in `_test`; it never falls back to `DATABASE_URL`. The preparation script creates the test database if needed and runs `prisma migrate deploy` against that database only.
- Frontend: no Vitest/Jest/Playwright/Cypress suite was found.
- No CI workflow was found.

### Available commands

Backend scripts:

```bash
npm run build
npm test               # prepares the guarded MySQL test DB, then runs all integration suites
npm run test:integration
npm run test:integration:prepare
npm run start
npm run start:dev
npm run start:prod
npm run lint              # includes --fix and can modify files
npm run format            # modifies files
npm run prisma:generate
npm run prisma:migrate
npm run prisma:studio
npm run prisma:seed
npm run cleanup:invalid-products
```

Frontend scripts:

```bash
npm run dev
npm run build
npm run start
npm run lint
```

### Verification performed for this handoff update

Only read-only repository/Git/source inspection was performed before editing this file. No build, lint, typecheck, integration test, migration, seed, server, provider call, or browser QA was run because this task permits only the handoff file to be modified. The suites and scripts above are verified to exist in source, but no current-HEAD pass/fail claim is made by this update.

## 19. Documentation Inventory

- `README.md`: product overview, local setup, original feature/API summaries, chat, storage, security, SEO, and development notes. It predates the August coupon/notification/maintenance/SSR series and is secondary to source. It contains demo seed credentials; do not reuse them in production.
- `codemarket-backend/docs/api-endpoints.md`: old endpoint inventory. Low authority and clearly stale versus current controllers. It incorrectly describes local source storage and legacy/nonexistent routes.
- `codemarket-backend/prisma/schema.prisma`: authoritative current data model.
- `codemarket-backend/prisma/migrations/*/migration.sql`: authoritative schema evolution, especially chat.
- `codemarket-backend/prisma/seed.ts`: repeatable demo roles/users/seller/catalog/order/reviews; development/demo only.
- `codemarket-backend/test/` and `jest.integration.config.js`: guarded MySQL integration harness and eight domain suites; tests require a `_test` database.
- `codemarket-backend/.env.test.example`: non-secret template for `codemarket_test`; actual credentials remain environment-specific.
- `codemarket-frontend/docs/` and `hooks/`: present locally but no meaningful tracked files were found within them.
- No roadmap, architecture decision record, constitution, CI documentation, deployment runbook, or formal specification was found.

## 20. Coding Conventions

Conventions repeatedly visible in source:

- Nest folders use `<domain>.module.ts`, `.controller.ts`, `.service.ts`, plus `dto/`.
- Controllers are transport/guard-focused; services perform Prisma queries and business checks.
- DTO classes use class-validator decorators and global whitelist/transform behavior.
- Prisma fields are camelCase in code and map to snake_case table/column names.
- Soft-deletable queries usually include `deletedAt: null`; ownership is checked inside services.
- API pagination generally returns `items`, `total`, `page`, `limit`, `totalPages`, `hasNext`, `hasPrev`; chat cursor responses add `hasMore` and `nextCursor`.
- Decimal values are converted with `Number(...)` before API serialization.
- Admin side effects write `AuditLog` rows with dotted or uppercase action strings. Action naming is not fully uniform.
- Frontend feature API modules expose objects such as `productsApi`, `sellerApi`, `chatApi`.
- Frontend interactive components use local state/effects and explicit loading/error/toast state.
- Shared visual primitives use `neo-*` CSS classes and semantic Tailwind tokens.
- Frontend imports generally use `@/`; backend imports are relative.
- Root `.editorconfig` requires UTF-8, LF, final newline, and trimmed trailing whitespace.

Do not assume a strict formatter/quote convention. Backend source mixes single and double quotes, and no ESLint/Prettier config file was found even though packages/scripts exist.

## 21. Architectural Constraints

- Treat backend guards and service ownership checks as the security boundary; frontend middleware/AuthGate are UX layers.
- Keep source-file downloads behind `DownloadsService`; never expose permanent private R2 URLs.
- Keep public images and private source files in their separate bucket methods.
- Preserve idempotency around paid-order transitions and seller transaction uniqueness.
- Preserve checkout idempotency keys, payment intent leases, coupon reservations, and immutable paid-order discount snapshots as one lifecycle.
- Any wallet change must move matching balance buckets and transaction status atomically.
- Do not release a seller transaction while its order item has an open/in-review dispute.
- Chat persistence goes through REST/service validation; Socket.IO broadcasts persisted state and should not become a second unvalidated write path.
- Admin chat history must remain report-scoped and view actions must remain audited.
- Stable chat pagination depends on `(timestamp, id)` ordering and the existing indexes.
- New chat/report changes may require both Prisma schema and ordered SQL migrations.
- Keep backend and frontend upload limits synchronized, but backend limits remain authoritative.
- Reuse `lib/api.ts` for JSON calls where possible so refresh/blocked-session behavior stays consistent.
- Reuse `components/ui`, `components/common`, and admin shared states instead of introducing one-off styling.
- Private/account pages must stay no-indexed in metadata/middleware.
- Maintenance bypass metadata skips only maintenance enforcement; it must never skip JWT, roles, ownership, throttling, or provider verification.
- New business-write routes should remain blocked by default in hard/read-only modes and receive explicit `MaintenanceScope` metadata when partial-mode control is required.
- Admin notifications must enqueue durably and idempotently without making the triggering user action wait for SMTP.
- Integration tests must use `TEST_DATABASE_URL` with a database name ending in `_test`; never point the preparation script at a development or production database.

## 22. Current Project Status

### Implemented and verified from source

- Two-application NestJS/Next.js marketplace architecture.
- Credentials/Google auth, verification, reset, rotating cookie JWTs, blocked-user enforcement.
- Public server-first catalog/filter/sort/detail/category/seller shop, error/loading boundaries, JSON-LD, metadata, robots, and sitemap.
- Seller profile/product CRUD, multipart assets, moderation lifecycle.
- Admin user/category/product/review/order/report/audit/announcement tools, action center, queue counts, and sidebar badges.
- Seller/Admin product moderation distinguishes seller `hidden` from authoritative `admin_hidden`.
- Cart, per-product coupon application, idempotent order snapshots, payOS intent creation/webhook, mock payment, and manual order approval.
- Product coupon CRUD, public/private visibility, min/cap rules, usage limits, atomic reservation/consume/release/expiry, and paid-history snapshots.
- Protected downloads and download audit counters.
- Reviews, product reports, disputes/comments.
- Seller wallet, commission, transaction hold/release, payout method/request/admin processing.
- Realtime chat, cursor pagination, unread/read, typing, presence, pin/unpin, recall, quick replies, multi-image messages, reports, admin history and locks.
- Durable idempotent Admin notification delivery with retries/leases/restart recovery, plus dispute, payout, chat-report, and aggregated product-report wiring.
- Persistent scheduled Maintenance Mode with `OFF`, `HARD`, `READ_ONLY`, scoped `PARTIAL`, critical-route policy, Admin recovery, HTTP/WebSocket enforcement, and frontend maintenance UX.
- R2 storage abstraction and SMTP templates.
- Health/liveness/readiness endpoints and request/error logging.
- Eight backend MySQL integration suites containing 120 cases.

### Partially implemented

- Seller moderation state: `SellerStatus` exists and new profiles are `pending`, but no admin seller approval workflow was found and seller services do not enforce approved status. `becomeSeller` promotes the user's role immediately.
- Transaction maturation: `availableAt` and hold days are recorded, but release is manual; no scheduler/worker was found.
- Source-file version lifecycle: update deactivates prior files, standalone upload does not; old R2 objects are not cleaned up.
- Non-JSON frontend requests: some raw `fetch` paths lack the central refresh retry.
- Health/readiness: database is checked; external dependencies are only partially represented.
- Admin notifications are durable in MySQL, but the worker runs inside each API instance; there is no independent queue process or external broker.
- Maintenance state is persistent but cached per backend instance for a configurable default of 3 seconds; there is no shared invalidation.
- Frontend has no automated test suite. Its `next lint` script is deprecated and prompts for configuration in the current Next.js setup.
- Documentation: README is useful, but endpoint documentation is out of sync.
- Verification: integration suites exist, but this handoff update did not rerun them or builds.

### Planned / documented / schema-only

- VNPay, MoMo, and PayPal: payment enum values and frontend labels exist without provider implementations.
- Refund/cancellation processing: statuses/labels exist, but no end-to-end state transition/refund workflow was found.
- Dispute attachments: JSON column exists, but upload/API/UI support was not found.
- Seller status approval/suspension/rejection: schema values exist without a complete moderation workflow.

### Unknown / needs manual verification

- Whether current migrations are applied to the target MySQL database.
- Whether all eight integration suites pass against the current local/test database at this exact HEAD.
- Whether actual SMTP, Google OAuth, R2, and payOS credentials/configuration work.
- Whether the in-process notification worker is enabled and healthy in every production deployment instance.
- Whether webhook routing and proxy/cookie domains match deployment.
- Cross-browser/mobile layout and accessibility behavior.
- Realtime reconnect behavior under network loss and multiple backend instances.
- Payment, download, wallet, and payout correctness against production data.
- Current backend/frontend build status and standalone frontend ESLint status at this HEAD.

## 23. Git / Worktree Status

Initial inspection for this update returned a clean `main` worktree at HEAD `dcbe76e`. The branch tracks `origin/main` and is ahead `0`, behind `0`. A concurrent unstaged Admin Maintenance copy edit appeared during the update.

```text
Branch: main
HEAD: dcbe76ed887446ed9663f906b9f1b3d4e733f4ab
Tracking: main...origin/main (ahead 0, behind 0)
Staged: none
Unstaged:
  PROJECT_CONTEXT_HANDOFF.md (this task)
  codemarket-frontend/app/admin/system/page.tsx (concurrent wording-only edit)
Untracked: none
```

The only change made by this task is this handoff update. The concurrent source edit changes Admin Maintenance wording such as “Admin” to “Quản trị viên” and removes technical UTC phrasing; this task did not alter it. No project source/config/migration file was modified by this task. No commit, push, reset, checkout, migration, or database operation was performed.

## 24. Recent Development History

This section is inferred from Git history plus current source, not runtime verification. There are 24 commits after the original `4d3a7bf` snapshot.

- `dcbe76e` (2026-08-23): hides gallery thumbnails on mobile.
- `9da687a`: adds scheduled read-only and scoped partial Maintenance Mode.
- `ae62031`: hardens maintenance critical whitelists and WebSocket enforcement.
- `9933b82` / `a736efc`: add frontend maintenance UX/Admin controls and persistent backend enforcement.
- `aff1823`: prevents sellers from bypassing Admin product moderation locks.
- `9884821`: moves Admin email delivery to a durable asynchronous DB-backed worker.
- `3577ef9`, `96dc27a`, `c7187ec`: harden public SEO, server/client boundaries, navigation, loading, and error handling.
- `47e4230`: adds Admin action-center counts and badges.
- `9e0f08a`, `d68d8a2`, `a1caca6`: add Admin notification infrastructure, high-priority event wiring, and product-report aggregation/escalation.
- `c4ecf0e`, `ed599b9`, `b65235f`, `2142105`, `ed2676b`, `c86063b`: implement and harden coupons, checkout/payment idempotency, visibility, business rules, and integration coverage.
- `3a0bf79`: adds the shared responsive dashboard drawer and home CTA refinements.
- `6164fdd`: improves fullscreen product-image responsiveness.

The most recent commit is product-gallery UI polish. The most recent substantial development area is Maintenance Mode; the broader August series also materially changed coupons/commerce, notifications/Admin operations, product moderation, and public rendering.

## 25. Incomplete Work / TODO / Technical Debt

### Likely unfinished or latent features

- VNPay/MoMo/PayPal integrations.
- Refund/cancel workflows.
- Seller-profile status moderation and enforcement.
- Automatic release of matured seller transactions.
- Dispute attachments.
- Independent/background deployment and observability for the Admin notification worker.
- Shared Maintenance Mode invalidation for horizontally scaled deployments.

### Technical debt

- Backend integration coverage now exists, but there is still no frontend automated suite and no CI.
- Large files with broad responsibilities: `admin.service.ts` (1,931 lines), `chat.service.ts` (1,526), `coupons.service.ts` (971), `seller.service.ts` (954), `chat-room.tsx` (946), `wallet.service.ts` (910), `chat-report-detail.tsx` (865), and `seller-product-coupons.tsx` (681).
- API contract types are duplicated by hand between backend and frontend.
- Raw frontend fetch/XHR paths duplicate error/refresh handling.
- In-memory chat presence/rate limiting is single-instance only.
- Public technology filtering loads all matching products into memory before pagination.
- R2 object lifecycle is incomplete for product deletion/source replacement/chat recall.
- Example env does not document all source-referenced variables.
- `codemarket-backend/docs/api-endpoints.md` is stale.
- Frontend standalone lint is not configured for current CLI use (`next lint` is deprecated/interactive); backend lint/format scripts mutate files.
- Default production branding/origin/cookie fallbacks are tied to `phodev.xyz`.
- Mock payment is not environment-gated.
- `lib/mock/data.ts` contains archived mock data but has no imports; it is not in a production path today.

### Literal marker search

No meaningful `TODO`, `FIXME`, `HACK`, `XXX`, `NOT IMPLEMENTED`, skipped tests, or disabled tests were found outside generated/vendor files. Ordinary `throw new Error` uses are error propagation/context guards, not stubs. Placeholder images are intentional UI fallbacks.

## 26. Known Risks / Fragile Areas

- Financial correctness spans payment, order, wallet, admin manual approval, disputes, and email. Changes require transaction/idempotency review.
- A production deployment with missing JWT env values could use unsafe fallback secrets.
- The authenticated mock-payment endpoint can mark orders paid without a provider and is not restricted to development.
- Seller `pending` status currently does not prevent selling operations after immediate role promotion.
- Chat state is complex and duplicated across REST, socket events, refs, local arrays, unread events, and admin serializers; regressions can be timing-dependent.
- Horizontally scaling Socket.IO without a shared adapter will fragment presence, rooms, and in-memory rate limits.
- File uploads are buffered in memory and lack malware/archive validation.
- Object deletion and source versioning can leak orphaned R2 objects or expose multiple active source records.
- Admin emails have a durable retry worker, but other external provider calls and seller emails do not share a general queue/retry framework.
- Public server fetches distinguish actual 404s from other API failures, but runtime behavior still depends on backend availability and correct proxy/origin configuration.
- Frontend and backend price/upload configs can drift.
- Bank UX can display VietQR banks that backend rejects because backend accepts only its static ten-bank list.
- Focused backend integration tests reduce risk in the newly covered domains, but untested frontend/provider flows and uncovered legacy services remain fragile.
- Maintenance cache invalidation is per process, so separate backend instances can disagree for up to `MAINTENANCE_CACHE_TTL_MS` (default 3 seconds).
- The Admin notification worker is in-process; delivery depends on at least one healthy API instance with the worker enabled.

## 27. Critical Files for Future AI

- `README.md`
  - Responsibility: current project narrative and local setup.
  - Why important: fastest overview, but must be checked against source.
- `codemarket-backend/package.json`
  - Responsibility: backend dependencies/scripts.
  - Why important: authoritative executable commands.
- `codemarket-backend/src/main.ts`
  - Responsibility: HTTP bootstrap, CORS, Helmet, validation, Swagger.
  - Why important: global transport/security behavior.
- `codemarket-backend/src/app.module.ts`
  - Responsibility: backend module graph and global throttling/logging.
  - Why important: system composition and global throttling/maintenance guard order.
- `codemarket-backend/prisma/schema.prisma`
  - Responsibility: complete database model.
  - Why important: ownership, constraints, enums, indexes.
- `codemarket-backend/prisma/migrations/20260604101147_init/migration.sql`
  - Responsibility: base marketplace schema.
  - Why important: deployed-schema baseline.
- `codemarket-backend/prisma/migrations/20260704120000_chat_pagination_report_guards/migration.sql`
  - Responsibility: chat cursor/open-report constraints.
  - Why important: concurrency and pagination correctness.
- `codemarket-backend/prisma/migrations/20260706110000_cleanup_duplicate_open_chat_reports/migration.sql`
  - Responsibility: open-report data cleanup.
  - Why important: chat migration/data compatibility.
- `codemarket-backend/prisma/migrations/20260815100000_add_product_coupons/migration.sql`
  - Responsibility: coupon schema, order/cart snapshots, redemptions, and usage counters.
  - Why important: coupon concurrency and paid-history compatibility.
- `codemarket-backend/prisma/migrations/20260822210000_async_admin_notification_delivery/migration.sql`
  - Responsibility: durable Admin notification retry/lease state.
  - Why important: worker recovery and scan performance.
- `codemarket-backend/prisma/migrations/20260823010000_advanced_maintenance_modes/migration.sql`
  - Responsibility: advanced maintenance modes and blocked scopes.
  - Why important: latest migration and compatibility conversion from the legacy enabled flag.
- `codemarket-backend/src/auth/auth.service.ts`
  - Responsibility: registration/login/refresh/reset/Google/token issuance.
  - Why important: central security lifecycle.
- `codemarket-backend/src/auth/strategies/jwt.strategy.ts`
  - Responsibility: JWT extraction and fresh user validation.
  - Why important: blocked/deleted account enforcement.
- `codemarket-backend/src/auth/auth-cookie.helper.ts`
  - Responsibility: cookie security/domain behavior.
  - Why important: local/production auth compatibility.
- `codemarket-backend/src/common/filters/http-exception.filter.ts`
  - Responsibility: standard API errors and logging.
  - Why important: frontend-visible contract.
- `codemarket-backend/src/common/i18n/error-message.util.ts`
  - Responsibility: error localization/sanitization.
  - Why important: prevents technical leakage and defines user messages.
- `codemarket-backend/src/seller/seller.service.ts`
  - Responsibility: seller onboarding, products, assets, orders, revenue.
  - Why important: product ownership and upload rules.
- `codemarket-backend/src/products/products.service.ts`
  - Responsibility: public catalog/detail.
  - Why important: discovery filtering and public visibility.
- `codemarket-backend/src/orders/orders.service.ts`
  - Responsibility: idempotent checkout, coupon reservation, order creation, and scoped reads.
  - Why important: price/discount snapshots and concurrency.
- `codemarket-backend/src/payments/payments.service.ts`
  - Responsibility: mock/payOS completion.
  - Why important: paid-state idempotency and downstream wallet effects.
- `codemarket-backend/src/wallet/wallet.service.ts`
  - Responsibility: commissions, balances, transaction release, payouts.
  - Why important: financial invariants.
- `codemarket-backend/src/downloads/downloads.service.ts`
  - Responsibility: purchase authorization and file streaming.
  - Why important: private source access boundary.
- `codemarket-backend/src/storage/drivers/r2-storage.driver.ts`
  - Responsibility: R2 operations and file validation.
  - Why important: all persisted media/source storage.
- `codemarket-backend/src/disputes/disputes.service.ts`
  - Responsibility: dispute ownership/comments/status.
  - Why important: buyer/seller/admin access and wallet blocking.
- `codemarket-backend/src/chat/chat.service.ts`
  - Responsibility: chat persistence, pagination, moderation rules.
  - Why important: largest realtime domain core.
- `codemarket-backend/src/chat/chat.gateway.ts`
  - Responsibility: Socket.IO auth, rooms, presence, events.
  - Why important: realtime behavior and scale constraints.
- `codemarket-backend/src/admin/admin.service.ts`
  - Responsibility: all admin moderation/manual approval/chat history.
  - Why important: high-coupling cross-domain logic.
- `codemarket-backend/src/coupons/coupons.service.ts`
  - Responsibility: coupon validation, pricing, reservation, consumption, release, and expiry.
  - Why important: checkout/payment concurrency and discount correctness.
- `codemarket-backend/src/notifications/admin-notification.service.ts`
  - Responsibility: durable idempotent Admin email enqueue and event templates.
  - Why important: user actions must not wait for SMTP or lose alerts.
- `codemarket-backend/src/notifications/admin-notification-delivery.worker.ts`
  - Responsibility: atomic claims, retries, leases, and terminal delivery states.
  - Why important: durable asynchronous execution.
- `codemarket-backend/src/notifications/product-report-notification.service.ts`
  - Responsibility: incident aggregation, cooldown, and escalation policy.
  - Why important: bounds notification noise while preserving high-risk alerts.
- `codemarket-backend/src/maintenance/maintenance.guard.ts`
  - Responsibility: global HTTP enforcement for hard/read-only/partial modes.
  - Why important: backend is the authoritative maintenance boundary.
- `codemarket-backend/src/maintenance/maintenance.service.ts`
  - Responsibility: persistent config, scheduling, effective state, cache, and audit logs.
  - Why important: Admin recovery and multi-instance staleness semantics.
- `codemarket-frontend/package.json`
  - Responsibility: frontend dependencies/scripts.
  - Why important: framework versions and commands.
- `codemarket-frontend/middleware.ts`
  - Responsibility: auth/role/maintenance redirects and no-index headers.
  - Why important: first frontend navigation layer; backend remains authoritative.
- `codemarket-frontend/app/layout.tsx`
  - Responsibility: root providers/layout/metadata.
  - Why important: application-wide frontend composition.
- `codemarket-frontend/lib/api.ts`
  - Responsibility: credential REST client and refresh retry.
  - Why important: shared error/session behavior.
- `codemarket-frontend/components/auth/auth-provider.tsx`
  - Responsibility: current-user context.
  - Why important: frontend auth state.
- `codemarket-frontend/components/auth/auth-gate.tsx`
  - Responsibility: client route/role/profile gating.
  - Why important: protected-layout UX.
- `codemarket-frontend/lib/constants.ts`
  - Responsibility: API/site URLs and mirrored limits.
  - Why important: environment coupling.
- `codemarket-frontend/lib/commerce.ts`
  - Responsibility: cart/order/payment/download client.
  - Why important: purchase frontend contract.
- `codemarket-frontend/app/checkout/page.tsx`
  - Responsibility: idempotent order/payment QR/polling UI.
  - Why important: core buyer conversion and retry workflow.
- `codemarket-frontend/app/admin/system/page.tsx`
  - Responsibility: Admin maintenance configuration and scheduling UI.
  - Why important: operational recovery path.
- `codemarket-frontend/app/maintenance/page.tsx`
  - Responsibility: hard-maintenance UX and retry behavior.
  - Why important: public outage behavior without generic-503 confusion.
- `codemarket-frontend/lib/server/public-marketplace.ts`
  - Responsibility: server-only public catalog fetching and typed errors.
  - Why important: server-first rendering and maintenance redirects.
- `codemarket-frontend/lib/maintenance-paths.ts`
  - Responsibility: maintenance path/error classification.
  - Why important: only `MAINTENANCE_MODE` hard failures should redirect.
- `codemarket-frontend/components/seller/seller-product-coupons.tsx`
  - Responsibility: seller coupon CRUD, validation, preview, visibility, and usage UI.
  - Why important: primary coupon-management surface.
- `codemarket-frontend/lib/seller.ts`
  - Responsibility: seller JSON/multipart API client.
  - Why important: seller transport and refresh inconsistencies.
- `codemarket-frontend/components/seller/seller-product-form.tsx`
  - Responsibility: product validation/assets/editor.
  - Why important: seller product creation/update UX.
- `codemarket-frontend/lib/chat.ts`
  - Responsibility: chat REST/XHR/deduplication.
  - Why important: frontend chat data boundary.
- `codemarket-frontend/components/providers/chat-socket-provider.tsx`
  - Responsibility: authenticated socket lifecycle.
  - Why important: app-wide realtime connection.
- `codemarket-frontend/components/chat/chat-room.tsx`
  - Responsibility: timeline and realtime reconciliation.
  - Why important: most complex frontend component.
- `codemarket-frontend/components/chat/conversation-list.tsx`
  - Responsibility: cursor list and socket merging.
  - Why important: unread/ordering behavior.
- `codemarket-frontend/components/admin/chat-report-detail.tsx`
  - Responsibility: moderation history/search/status/lock UI.
  - Why important: admin privacy boundary UX.
- `codemarket-frontend/lib/marketplace.ts`
  - Responsibility: report/dispute API client.
  - Why important: buyer/seller/admin moderation contract.
- `codemarket-frontend/app/globals.css`
  - Responsibility: design tokens and Neo Brutalism primitives.
  - Why important: visual/accessibility consistency.

## 28. Local Development Guide

### Prerequisites inferred from repository

- Node.js/npm compatible with the declared packages.
- MySQL database.
- Backend/frontend env files based on their examples.
- R2, SMTP, Google, and payOS config only for the corresponding workflows.

### Backend

```bash
cd codemarket-backend
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run start:dev
```

The README expects a MySQL database named/configured through `DATABASE_URL`. Default backend URL is `http://localhost:3001`; Swagger is `http://localhost:3001/api/docs`.

Backend integration tests use a separate database and refuse unsafe names:

```bash
cd codemarket-backend
# Set TEST_DATABASE_URL to a MySQL database whose name ends with _test.
npm test
```

The test preparation script creates that test database if needed and applies migrations with `prisma migrate deploy`. It never falls back to the development/production `DATABASE_URL`.

### Frontend

```bash
cd codemarket-frontend
npm install
cp .env.example .env.local
npm run dev
```

Default frontend URL is `http://localhost:3000` and the default API URL is `http://localhost:3001/api`.

On PowerShell, use `Copy-Item .env.example .env` / `Copy-Item .env.example .env.local` instead of `cp` if preferred.

### Verification after changes

```bash
cd codemarket-backend
npm run build

cd ../codemarket-frontend
npm run build
```

Run focused manual QA in addition to backend integration tests for provider, browser, and realtime workflows. Avoid `npm run lint` in a read-only review because the backend script includes `--fix`; frontend `npm run lint` currently invokes deprecated interactive `next lint`. Avoid `npm run format` unless formatting changes are intended.

## 29. Where to Continue From Here

### Current branch

`main`

### Current HEAD

`dcbe76ed887446ed9663f906b9f1b3d4e733f4ab`

### Worktree state

Clean before this documentation update. `main` tracks `origin/main` at ahead `0`, behind `0`. Final review shows two unstaged files: this handoff and a concurrent wording-only change in `codemarket-frontend/app/admin/system/page.tsx`. No staged or untracked files are present. Preserve the concurrent source edit.

### Most recently active subsystem

Latest commit: responsive product image gallery behavior on mobile. Latest substantial subsystem: Maintenance Mode across persistent schema, global HTTP policy, WebSocket enforcement, critical whitelists, Admin recovery/configuration UI, and public maintenance handling. Immediately preceding active areas were product moderation locks, durable Admin notifications/action counts, public SSR/SEO, and coupon/checkout hardening.

### Work currently in progress

A wording/localization polish is visible in `codemarket-frontend/app/admin/system/page.tsx`: it uses “Quản trị viên”, simplifies the maintenance heading, and replaces technical UTC copy with user-facing schedule guidance. Ownership is concurrent/unknown; preserve it unless the developer confirms otherwise. This task itself only refreshes the handoff.

### What appears completed

The August series is committed on `main`: coupon lifecycle and checkout/payment idempotency; durable Admin email delivery and report aggregation; Admin action counts; server-first public marketplace/SEO; product `admin_hidden` enforcement; and scheduled hard/read-only/scoped-partial Maintenance Mode. Source, migrations, frontend surfaces, and focused backend integration suites exist for these areas.

### What appears incomplete

Frontend automated tests/CI, seller-status moderation enforcement, VNPay/MoMo/PayPal/refund flows, automatic wallet release, dispute attachments, consistent non-JSON token refresh, complete R2 object lifecycle management, shared maintenance cache invalidation, and an independently deployed notification worker remain incomplete or absent.

### Recommended next inspection

1. Confirm the target database has all migrations through `20260823010000_advanced_maintenance_modes` without applying anything to production implicitly.
2. For Maintenance work, inspect `maintenance.service.ts`, `maintenance.guard.ts`, `chat.gateway.ts`, frontend middleware/error helpers, and `/admin/system` together.
3. For notification work, inspect both enqueue policy and `admin-notification-delivery.worker.ts`; preserve idempotency keys, lease recovery, and non-blocking domain behavior.
4. For coupon/checkout work, inspect cart, order, coupon, payment, wallet, schema, and integration tests as one transactional lifecycle.
5. Continue treating `docs/api-endpoints.md` as stale and prefer controllers/source.

### Recommended next verification

1. Set a guarded `TEST_DATABASE_URL` ending in `_test`, run all backend integration suites, then run backend and frontend production builds.
2. Verify Prisma migration status separately for development/test/production targets; never substitute the production URL into test preparation.
3. Manually exercise Admin maintenance self-recovery, hard/read-only/partial UI, runtime transitions, generic 503 behavior, socket behavior, and multi-instance cache timing.
4. Manually exercise coupon public/private discovery, concurrent checkout retry, payOS webhook retry, wallet credit, and late-webhook reconciliation against representative data.
5. Verify notification worker health/retry behavior with actual SMTP configuration and add frontend/browser automation before further cross-cutting UI changes.

## 30. Instructions for the Next AI

1. This file is a context snapshot, not an absolute source of truth.
2. Re-read the current source before changing code; source wins if it conflicts with this document.
3. Do not assume roadmap, enum, schema, UI label, or documentation-only features are implemented.
4. Run `git status`, `git diff`, and `git diff --cached` before editing.
5. Re-run Git status and preserve any later staged, unstaged, or untracked work; this snapshot began from a clean tree.
6. Read the relevant controller, service, DTO, Prisma model/migrations, frontend client, types, and route/component before changing a cross-stack feature.
7. Keep auth/ownership checks in the backend even if the frontend already gates the UI.
8. For database changes, update both Prisma schema and a correctly ordered migration; verify existing data compatibility.
9. For financial/chat/notification/maintenance changes, preserve transactions, idempotency, cursor ordering, leases, audit logging, participant boundaries, critical whitelists, and backend enforcement.
10. Run proportionate verification after edits. Use the guarded backend integration setup, both builds when permitted, and focused manual QA for provider/realtime/upload/maintenance flows.
11. Do not claim tests, migration application, deployment, or manual QA succeeded unless actually performed.
12. Do not expose `.env` contents, access tokens, credentials, private keys, or connection strings in output.
13. Prefer shared API/UI utilities and existing Neo Brutalism tokens over new one-off patterns.
14. Treat `codemarket-backend/docs/api-endpoints.md` as stale until reconciled with controllers.
15. If this handoff and current source disagree, update your understanding from current source rather than editing code to match the handoff.
