# Project Context Handoff

> Snapshot date: 2026-08-15 (Asia/Saigon). This document is a static-analysis handoff, not an absolute source of truth. No runtime database, payment provider, email provider, or object-storage environment was exercised while preparing it.

## 1. Executive Summary

CodeMarket, branded in the UI as **PHODEV.STORE**, is a Vietnamese marketplace for source code, templates, UI kits, plugins, scripts, and other digital developer products. The repository contains two separately installed npm applications:

- `codemarket-backend/`: NestJS REST API and Socket.IO chat server, backed by Prisma and MySQL.
- `codemarket-frontend/`: Next.js 15 App Router application using React 19, TypeScript, and Tailwind CSS.

The implemented product covers public product discovery, email/password and Google authentication, seller onboarding and product submission, admin moderation, cart/order/payment/download flows, reviews, product reports, disputes, seller wallet/payout operations, announcements, and buyer/seller realtime chat with admin report moderation.

The latest committed development area is chat. Recent commits added Socket.IO messaging, cursor pagination, multi-image messages, read/pin/recall state, quick replies, moderation reports, conversation locking, presence, and frontend synchronization. The code exists across backend, frontend, schema, and migrations, but there are no automated tests in either application.

Important snapshot facts:

- Branch: `main`
- HEAD: `4d3a7bfba68109f4e8d6c519a69f33b303d12e3a`
- Remote tracking: `main...origin/main` with no ahead/behind indication
- Initial worktree at the beginning of analysis: clean.
- Concurrent changes appeared while analysis was running: seller navigation, favicon/PWA assets, `logo.jpg`, and `site.webmanifest`. They were not created or altered by this task and must be preserved.
- `PROJECT_CONTEXT_HANDOFF.md` is the only file created by this task.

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
- Buyers can review only products in their own paid orders and can have at most one non-deleted review per product.
- Downloads require a paid order owned by the current user.
- One buyer/seller/product tuple maps to one chat conversation.
- Chat blocks detected phone numbers, email addresses, external URLs, and named social platforms before persistence.
- A message can be recalled by its sender for 10 minutes and a conversation can have at most three pinned messages.
- Admin chat access is routed through a conversation report; conversation lock/unlock also requires at least one report.
- A buyer may open one dispute per order item. Closed disputes reject new comments.
- Sale proceeds first become `pending` or `held`; open disputes prevent release.
- Payout amounts are fixed at 50,000, 100,000, 200,000, or 500,000 VND, subject to available balance and a Vietnam-calendar-day limit.

### Documentation versus implementation

`README.md` is broadly aligned with the current product and was updated in the latest development series. `codemarket-backend/docs/api-endpoints.md` is materially stale: it describes old category/product routes and local `uploads/files` storage, omits payOS/chat/wallet/current seller endpoints, and lists endpoints that do not exist. The source code, controllers, Prisma schema, and migrations should be preferred.

## 3. Repository Snapshot

### Repository root and workspace model

Repository root: `E:\Project\CodeMarket`

There is no root `package.json`, npm workspace, pnpm workspace, Turborepo, Nx, or other monorepo build orchestrator. Backend and frontend are independent npm projects with their own `package.json` and tracked `package-lock.json` files.

Tracked-file counts at inspection time:

- Repository total: 365
- Backend: 162
- Frontend: 201
- Root files: `.editorconfig` and `README.md`

Generated/runtime directories are present locally but ignored and were not analyzed as source: backend `node_modules/`, `dist/`, `uploads/`; frontend `node_modules/`, `.next/`; local env files also exist and were deliberately not read.

### Git snapshot

```text
Branch: main
HEAD: 4d3a7bfba68109f4e8d6c519a69f33b303d12e3a
HEAD subject: Merge pull request #1 from phohoccode/chat-feature
Tracking branch: origin/main
Staged changes at final validation: none
Untracked task output:
  PROJECT_CONTEXT_HANDOFF.md
Concurrent unstaged changes not made by this task:
  codemarket-frontend/app/seller/layout.tsx
  codemarket-frontend/public/images/android-chrome-192x192.png
  codemarket-frontend/public/images/android-chrome-512x512.png
  codemarket-frontend/public/images/apple-touch-icon.png
  codemarket-frontend/public/images/favicon-16x16.png
  codemarket-frontend/public/images/favicon-32x32.png
  codemarket-frontend/public/images/favicon.ico
  codemarket-frontend/public/images/logo.jpg (deleted)
  codemarket-frontend/public/images/site.webmanifest
```

The worktree was clean at the first status capture. A formatting-only manifest diff appeared first; by final validation, concurrent work had also changed the manifest name fields, replaced favicon/PWA binaries, deleted `logo.jpg`, and removed the `/seller/messages` item from seller navigation. Ownership and intent cannot be proven from Git alone. This task did not touch those files. `PROJECT_CONTEXT_HANDOFF.md` remains untracked until the developer stages it.

### Build and infrastructure discovery

- Package manager: npm for both applications.
- Backend build: Nest CLI (`nest build`).
- Frontend build: Next.js (`next build`).
- Database migration system: Prisma Migrate.
- No Dockerfile, Compose file, CI/CD workflow, deployment manifest, Redis config, queue system, or infrastructure-as-code file was found.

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

No evidence was found for Redis, background queues, cron workers, PostGIS/geospatial processing, maps, server-side media transformation, antivirus scanning, or a dedicated cache service.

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
- `prisma/` is the authoritative persistent model and migration history.
- Frontend `app/` owns routing and layout boundaries; interactive behavior is mostly delegated to client pages or `components/`.
- Frontend `lib/` owns API calls and small process-local/event-based state utilities. There is no unified query cache.
- Frontend `types/` duplicates API shapes for the UI; there is no generated shared contract package.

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

There is no durable background job system. Seller notification emails after webhook/manual approval and some chat emissions are fired asynchronously from the request process. Socket presence and socket-event rate limits are in process memory, so they are not shared across horizontally scaled backend instances.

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

`codemarket-backend/src/app.module.ts` imports all domain modules, applies a global 120 requests/minute throttler, and applies request logging to all routes. There is no global JWT guard; each protected controller explicitly uses guards.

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

Seller product ownership is enforced in `SellerService.findOwnedProduct`. Creation uploads assets before a Prisma transaction and deletes newly uploaded objects on transaction failure. Product lifecycle is `draft -> pending -> approved/rejected`; hiding uses `hidden`, and showing sends the product back to `pending` for moderation.

### Cart, orders, payments, and downloads

Important files:

- `src/cart/cart.service.ts`
- `src/orders/orders.service.ts`
- `src/payments/payments.service.ts`
- `src/payments/payos.service.ts`
- `src/downloads/downloads.service.ts`

Each user has one cart. Cart additions snapshot the current product price; order creation revalidates availability and calculates totals from current product prices. Coupon input is reserved but ignored.

payOS creation reuses an existing pending checkout link when possible. Webhook verification checks the payOS signature through the SDK and compares payment amount. The paid transition is guarded inside a Prisma transaction to avoid duplicate sales-count and wallet updates. A separate authenticated mock-payment endpoint and an admin manual-approval flow can also complete orders.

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

`src/admin/admin.service.ts` centralizes user/product/category/order/review/report/chat/audit moderation and manual order approval. It is a large cross-domain service (1,855 lines) and directly performs many Prisma operations and notification flows.

Announcements have public active-window reads and admin CRUD/toggle operations. Health routes provide liveness plus database readiness. The health payload reports whether payOS config is present, but readiness becomes unhealthy only when the database check fails; R2, SMTP, Google, and payOS connectivity are not probed.

## 8. Frontend Architecture

### App Router and rendering boundaries

The frontend uses Next.js App Router. Root layout installs Plus Jakarta Sans, global metadata, the top loader, `AuthProvider`, `ChatSocketProvider`, announcement popup, header, and footer.

Public catalog/product/shop pages use server components for metadata and initial public data where useful, then delegate filtering or actions to client components. Most authenticated pages are client components that load data in `useEffect`. Some route files are server wrappers around reusable client components, especially chat and dispute pages.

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

### API and state model

`lib/api.ts` is the shared JSON client. It sends credential cookies, attempts one `/auth/refresh` on 401, retries, maps backend error `message` into `Error`, and redirects blocked sessions to login.

Feature clients:

- `lib/auth.ts`: auth actions.
- `lib/products.ts`, `lib/sellers.ts`: public discovery.
- `lib/commerce.ts`: cart/order/payment/download.
- `lib/seller.ts`: seller multipart and JSON actions.
- `lib/admin.ts`: admin endpoints.
- `lib/marketplace.ts`: reports/disputes.
- `lib/chat.ts`: chat REST, XHR upload progress, and request deduplication.

There is no normalized query cache. Each page owns loading/error/data state. Cart count is synchronized with a module cache plus `codemarket:cart-changed` browser events. Chat unread state uses `codemarket:chat-unread-changed` events plus Socket.IO `conversation:updated`.

Multipart seller methods and download use raw `fetch`; unlike `apiRequest`, most do not automatically refresh an expired access cookie. Chat multipart upload implements its own refresh-and-retry path.

### Auth boundaries

- `middleware.ts` decodes the access JWT payload to redirect unauthenticated dashboard/messages/seller routes and non-admin users away from admin routes. It does not verify JWT signatures and is only a navigation optimization.
- `AuthProvider` calls `/auth/me` and owns the current user.
- `AuthGate` handles client redirects and optional role/profile constraints.
- Backend JWT, role, participant, and ownership checks remain the security authority.
- Private routes receive `X-Robots-Tag: noindex, nofollow`; layouts also export no-index metadata.

### Major feature data flows

#### Product discovery

`ProductCatalog` keeps filters and page in URL query parameters, debounces requests through effects, fetches categories/products, builds technology options from returned products plus defaults, and renders shared loading/error/empty states. Product detail is server-rendered from the API and includes JSON-LD, related products, review UI, cart/chat/report actions, and seller information.

#### Seller product editor

`components/seller/seller-product-form.tsx` loads categories/product state, performs native client validation, previews selected images, enforces configured counts/sizes, and submits a single multipart request for product fields/source/images. Existing images can be deleted through separate API calls. The seller list reloads after submit/hide/show/delete actions.

#### Checkout

The checkout page loads the cart, creates an order, creates/reuses a payOS link, renders QR/checkout URL, polls order status, and redirects or updates state after payment. The current UI does not invoke the mock-payment client helper.

#### Chat

`ChatSocketProvider` opens one authenticated socket for a signed-in user. `ConversationList` cursor-loads conversations and merges socket updates. `ChatRoom` loads newest messages, loads older pages on demand, reconciles REST and realtime results by message ID, handles read/pin/unpin/recall/typing/presence/report flows, and supports retryable multi-image XHR upload progress. Pinned messages have a separate endpoint/hook so they remain visible even when absent from the loaded timeline.

### UI conventions

The visual system is Neo Brutalism: 2px black borders, hard offset shadows, uppercase heavy typography, and semantic CSS/Tailwind tokens (`acid`, `punch`, `cyber`, `grass`, `paper`, `surface`). Shared primitives live in `components/ui`; shared loading/error/empty components live in `components/common` and `components/admin`.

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
| Coupons | Prisma model + reserved order DTO only | none | Schema/reserved only |
| VNPay/MoMo/PayPal | enum/UI labels only | status labels only | Not implemented |
| Refund/cancel processing | enum/status display only | filters/labels | No business workflow found |

## 10. API Architecture

All HTTP routes are under `/api`. Swagger is `/api/docs`. The following inventory is verified from controllers; grouped rows compress related CRUD endpoints without inventing routes.

| Method | Endpoint | Auth | Purpose / handler area |
| --- | --- | --- | --- |
| GET | `/api` | Public | Basic hello endpoint |
| GET | `/api/health`, `/health/live`, `/health/ready` | Public | Health and database readiness |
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
| GET/POST/PATCH/DELETE | `/api/cart`, `/cart/items`, `/cart/items/:itemId` | JWT | Server cart |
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
| GET/PATCH/DELETE | `/api/admin/products...` | Admin | Product moderation |
| GET/POST/PATCH/DELETE | `/api/admin/categories...` | Admin | Category management |
| GET/POST | `/api/admin/orders...`, `/orders/:id/manual-approve` | Admin | Order list/detail/manual approval |
| GET/PATCH/DELETE | `/api/admin/reviews...` | Admin | Review moderation |
| GET | `/api/admin/reports`, `/audit-logs...` | Admin | Dashboard metrics/audit trail |
| GET/POST/PATCH/DELETE | `/api/admin/announcements...` | Admin | Announcement management |
| GET | `/api/announcements/active` | Public | Active announcements |

Socket.IO `/chat` events:

- Client to server: `joinConversation`, `leaveConversation`, `markRead`, `typing`.
- Server to client: `joinedConversation`, `message:new`, `message:read`, `message:pinned`, `message:unpinned`, `message:revoked`, `conversation:updated`, `userTyping`, `online`, `offline`, `socketError`.

## 11. Database Model

### Engine and ORM

Prisma targets MySQL using `DATABASE_URL`. The schema has 30 models and 23 enums. IDs are generally CUID strings. Money is stored as `Decimal(12,2)` and serialized to numbers at service boundaries. Most entities have `createdAt`/`updatedAt`; many marketplace records also use nullable `deletedAt` soft deletion.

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

- Unique user email/username/Google ID.
- One seller profile, cart, wallet, and payout method per owner.
- Unique seller shop name/slug and product/category slug.
- One cart row per product.
- One review per user/product; deleted reviews can be revived.
- One dispute per order-item/buyer.
- One conversation per buyer/seller/product.
- One sale transaction per order-item/seller/type.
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
  "message": "localized message or message list",
  "path": "/api/...",
  "timestamp": "ISO-8601"
}
```

It translates common English/class-validator/Prisma/storage/auth errors into Vietnamese, logs 5xx at error level and 4xx at warning level, and avoids logging request bodies/headers. Request logging generates or propagates an `x-request-id`, returns it as a response header, and logs method, URL, status, duration, user ID, and role.

The response body does not include request ID. Frontend `apiRequest` generally throws `Error(message)` and pages map it to toast/error/empty components. Raw multipart/download clients implement similar parsing independently, creating some inconsistency in refresh and error behavior. Socket errors are emitted as `{ message }`.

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
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | payOS SDK | Required for payOS use |
| `PAYOS_RETURN_URL`, `PAYOS_CANCEL_URL` | Browser return/cancel | Optional derived defaults |
| `JSON_BODY_LIMIT` | Express JSON/urlencoded limit | Optional default `1mb`; absent from `.env.example` |
| `UPLOAD_IMAGE_DIR` | Legacy static image directory | Optional; absent from `.env.example` |

`PLATFORM_FEE_RATE`, `SELLER_TRANSACTION_HOLD_DAYS`, `JSON_BODY_LIMIT`, and `UPLOAD_IMAGE_DIR` are referenced in code but missing from the backend example file.

### Frontend variables

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_APP_NAME`
- `NEXT_PUBLIC_SITE_NAME`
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

- Backend TypeScript source files: 139; automated test files found: 0.
- Frontend TypeScript/TSX files: 183; automated test files found: 0.
- No Jest, Vitest, Playwright, Cypress, or e2e configuration was found.
- Neither `package.json` defines a `test` script.
- No CI workflow was found.

### Available commands

Backend scripts:

```bash
npm run build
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

### Verification performed for this handoff

Only read-only repository/Git inspection was performed. No build, lint, typecheck, test, migration, seed, server, provider call, or manual browser QA was run. Builds were intentionally not run because they write generated `dist/`/`.next/` output and this task permitted only the handoff file to be written. Therefore no pass/fail claim is made.

## 19. Documentation Inventory

- `README.md`: product overview, local setup, env examples, feature/API summaries, chat, storage, security, SEO, and development notes. It is the most current narrative document but remains secondary to source. It contains demo seed credentials; do not reuse them in production.
- `codemarket-backend/docs/api-endpoints.md`: old endpoint inventory. Low authority and clearly stale versus current controllers. It incorrectly describes local source storage and legacy/nonexistent routes.
- `codemarket-backend/prisma/schema.prisma`: authoritative current data model.
- `codemarket-backend/prisma/migrations/*/migration.sql`: authoritative schema evolution, especially chat.
- `codemarket-backend/prisma/seed.ts`: repeatable demo roles/users/seller/catalog/order/reviews; development/demo only.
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

## 22. Current Project Status

### Implemented and verified from source

- Two-application NestJS/Next.js marketplace architecture.
- Credentials/Google auth, verification, reset, rotating cookie JWTs, blocked-user enforcement.
- Public catalog/filter/sort/detail/category/seller shop and SEO metadata.
- Seller profile/product CRUD, multipart assets, moderation lifecycle.
- Admin user/category/product/review/order/report/audit/announcement tools.
- Cart, order snapshots, payOS creation/webhook, mock payment, manual order approval.
- Protected downloads and download audit counters.
- Reviews, product reports, disputes/comments.
- Seller wallet, commission, transaction hold/release, payout method/request/admin processing.
- Realtime chat, cursor pagination, unread/read, typing, presence, pin/unpin, recall, quick replies, multi-image messages, reports, admin history and locks.
- R2 storage abstraction and SMTP templates.
- Health/liveness/readiness endpoints and request/error logging.

### Partially implemented

- Seller moderation state: `SellerStatus` exists and new profiles are `pending`, but no admin seller approval workflow was found and seller services do not enforce approved status. `becomeSeller` promotes the user's role immediately.
- Transaction maturation: `availableAt` and hold days are recorded, but release is manual; no scheduler/worker was found.
- Source-file version lifecycle: update deactivates prior files, standalone upload does not; old R2 objects are not cleaned up.
- Non-JSON frontend requests: some raw `fetch` paths lack the central refresh retry.
- Health/readiness: database is checked; external dependencies are only partially represented.
- Documentation: README is useful, but endpoint documentation is out of sync.
- Verification: implementation exists but has no automated test coverage and was not built/run in this analysis.

### Planned / documented / schema-only

- Coupons: Prisma model and a reserved `couponCode` DTO field exist, but order creation always applies zero discount and has no coupon service/API/UI.
- VNPay, MoMo, and PayPal: payment enum values and frontend labels exist without provider implementations.
- Refund/cancellation processing: statuses/labels exist, but no end-to-end state transition/refund workflow was found.
- Dispute attachments: JSON column exists, but upload/API/UI support was not found.
- Seller status approval/suspension/rejection: schema values exist without a complete moderation workflow.

### Unknown / needs manual verification

- Whether current migrations are applied to the target MySQL database.
- Whether actual SMTP, Google OAuth, R2, and payOS credentials/configuration work.
- Whether webhook routing and proxy/cookie domains match deployment.
- Cross-browser/mobile layout and accessibility behavior.
- Realtime reconnect behavior under network loss and multiple backend instances.
- Payment, download, wallet, and payout correctness against production data.
- Build/typecheck/lint status at this HEAD.

## 23. Git / Worktree Status

Initial inspection returned a clean `main` worktree at HEAD `4d3a7bf`. During analysis, concurrent unstaged changes appeared. Final validation showed:

```text
M codemarket-frontend/app/seller/layout.tsx
M codemarket-frontend/public/images/android-chrome-192x192.png
M codemarket-frontend/public/images/android-chrome-512x512.png
M codemarket-frontend/public/images/apple-touch-icon.png
M codemarket-frontend/public/images/favicon-16x16.png
M codemarket-frontend/public/images/favicon-32x32.png
M codemarket-frontend/public/images/favicon.ico
D codemarket-frontend/public/images/logo.jpg
M codemarket-frontend/public/images/site.webmanifest
?? PROJECT_CONTEXT_HANDOFF.md
```

The text diffs remove the seller sidebar link to `/seller/messages` and give the web manifest the names `PhoDev - Code Market` / `PhoDev`; the icon files are binary replacements and `logo.jpg` is deleted. These changes appeared concurrently and were not made by this task. There are no staged changes. Do not overwrite, revert, or assume ownership of them without asking the developer.

No commit, push, reset, checkout, migration, or source edit was performed.

## 24. Recent Development History

This section is inferred from Git history, not runtime verification.

- `4d3a7bf` (2026-07-06): merged `chat-feature` into `main`.
- `aef0a2e`: updated README and corrected a chat migration.
- `2203c08`: optimized realtime state and moderation payloads; added cleanup for duplicate open reports and extracted frontend chat hooks.
- `454a4c6`: added multi-image message metadata and improved realtime synchronization.
- `ff8230a`: improved moderation/chat display.
- `cc93010`: strengthened cursor pagination, open-report uniqueness, admin report detail/history, and request handling.
- `977e76c` and `525c900`: stabilized chat pagination, image loading, and manual order approval transaction behavior.
- `224cd8c`: introduced the main realtime chat and moderation workflow.
- Earlier June commits focused on admin shared states, manual order approval, seller sale notifications, payout/bank UX, upload limits, and production auth/cookie behavior.

The most recently active subsystem is conclusively chat plus its admin moderation UI and migrations. The merged branch suggests that development series was considered ready to merge, but no tag, release, or test evidence proves production readiness.

## 25. Incomplete Work / TODO / Technical Debt

### Likely unfinished or latent features

- Coupon application.
- VNPay/MoMo/PayPal integrations.
- Refund/cancel workflows.
- Seller-profile status moderation and enforcement.
- Automatic release of matured seller transactions.
- Dispute attachments.

### Technical debt

- Zero automated tests and no CI.
- Large files with broad responsibilities: `admin.service.ts` (1,855 lines), `chat.service.ts` (1,512), `chat-room.tsx` (946), `wallet.service.ts` (873), `chat-report-detail.tsx` (865), `seller.service.ts` (834).
- API contract types are duplicated by hand between backend and frontend.
- Raw frontend fetch/XHR paths duplicate error/refresh handling.
- In-memory chat presence/rate limiting is single-instance only.
- Public technology filtering loads all matching products into memory before pagination.
- R2 object lifecycle is incomplete for product deletion/source replacement/chat recall.
- Example env does not document all source-referenced variables.
- `codemarket-backend/docs/api-endpoints.md` is stale.
- No lint config was found; backend lint/format scripts mutate files.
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
- External provider calls have no queue/retry framework. Some notification calls are fire-and-forget.
- Product detail catches API failures and converts them to not-found behavior, potentially masking backend outages as 404 pages.
- Frontend and backend price/upload configs can drift.
- Bank UX can display VietQR banks that backend rejects because backend accepts only its static ten-bank list.
- Lack of automated tests makes migrations, cursor ordering, permissions, and monetary balance transitions especially fragile.
- The current unstaged seller-navigation and branding/icon changes have unknown ownership; preserve them.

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
  - Why important: system composition.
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
  - Why important: latest migration/data compatibility.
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
  - Responsibility: order creation and scoped reads.
  - Why important: price/order snapshots.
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
- `codemarket-frontend/package.json`
  - Responsibility: frontend dependencies/scripts.
  - Why important: framework versions and commands.
- `codemarket-frontend/middleware.ts`
  - Responsibility: route redirects and no-index headers.
  - Why important: first frontend auth/navigation layer.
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
  - Responsibility: order/payment QR/polling UI.
  - Why important: core buyer conversion workflow.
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

There is no automated test command. Run focused manual QA for any affected workflow. Avoid `npm run lint` in a read-only review because the backend script includes `--fix`, and avoid `npm run format` unless formatting changes are intended.

## 29. Where to Continue From Here

### Current branch

`main`

### Current HEAD

`4d3a7bfba68109f4e8d6c519a69f33b303d12e3a`

### Worktree state

Modified. Concurrent unstaged work removes the seller messages navigation item, replaces favicon/PWA images, deletes `logo.jpg`, and updates the web manifest's branding fields. `PROJECT_CONTEXT_HANDOFF.md` is newly created by this task and is untracked. No staged changes were present at final validation.

### Most recently active subsystem

Realtime chat and admin chat moderation, including cursor pagination, multi-image messaging, report uniqueness/cleanup migrations, and frontend socket-state synchronization.

### Work currently in progress

The exact intent is not determined from repository evidence. The concurrent diff looks like a branding/favicon refresh plus seller-navigation cleanup, but that is an inference and must be confirmed with the developer.

### What appears completed

The `chat-feature` series was merged to `main`, and current source/schema/frontend all contain its major flows. Core marketplace/auth/seller/commerce/moderation/wallet features also have end-to-end static implementations.

### What appears incomplete

Automated tests/CI, seller-status moderation enforcement, coupon/provider/refund flows, automatic wallet release, dispute attachments, consistent non-JSON token refresh, and complete object lifecycle management.

### Recommended next inspection

1. Confirm the intent and ownership of the concurrent seller-navigation and branding/icon changes before touching them.
2. Check actual deployment/environment configuration without exposing secrets.
3. Confirm migration application state, especially the 2026-07 chat migrations.
4. Inspect any requested feature's current controller/service/client/page together; do not rely on `docs/api-endpoints.md`.
5. For chat work, start with `chat.service.ts`, `chat.gateway.ts`, `lib/chat.ts`, and `chat-room.tsx` plus the latest migrations.

### Recommended next verification

1. Run backend and frontend builds in a context where generated output is allowed.
2. Manually test credentials + refresh, seller product multipart upload, payOS webhook/idempotency, protected download, wallet release/payout, and dispute blocking.
3. Test chat with two participants and an admin: reconnect, cursor pagination, 10-image upload, recall window, pin limit, unread/read, open-report uniqueness, report history, and lock/unlock.
4. Add automated service/integration tests before further financial or chat refactoring.

## 30. Instructions for the Next AI

1. This file is a context snapshot, not an absolute source of truth.
2. Re-read the current source before changing code; source wins if it conflicts with this document.
3. Do not assume roadmap, enum, schema, UI label, or documentation-only features are implemented.
4. Run `git status`, `git diff`, and `git diff --cached` before editing.
5. Preserve all existing unstaged seller-navigation and branding/icon changes, plus any later uncommitted work.
6. Read the relevant controller, service, DTO, Prisma model/migrations, frontend client, types, and route/component before changing a cross-stack feature.
7. Keep auth/ownership checks in the backend even if the frontend already gates the UI.
8. For database changes, update both Prisma schema and a correctly ordered migration; verify existing data compatibility.
9. For financial/chat changes, preserve transactions, idempotency, cursor ordering, audit logging, and participant boundaries.
10. Run proportionate verification after edits. At minimum use both builds when permitted and perform focused manual QA for provider/realtime/upload flows.
11. Do not claim tests, migration application, deployment, or manual QA succeeded unless actually performed.
12. Do not expose `.env` contents, access tokens, credentials, private keys, or connection strings in output.
13. Prefer shared API/UI utilities and existing Neo Brutalism tokens over new one-off patterns.
14. Treat `codemarket-backend/docs/api-endpoints.md` as stale until reconciled with controllers.
15. If this handoff and current source disagree, update your understanding from current source rather than editing code to match the handoff.
