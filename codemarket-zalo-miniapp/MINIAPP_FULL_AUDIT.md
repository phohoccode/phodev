# CodeMarket Zalo Mini App - Full Audit

Audit date: 2026-09-01
Audited branch: `feat/zalo-miniapp`
Audited commit: `19f1b82`
Audit mode: source-first audit followed by scoped hardening; no schema, deployment, or production data was changed.

## 1. Executive Summary

The Mini App has a coherent buyer-facing architecture and several strong production patterns: a centralized API client, server-authoritative checkout/payment state, durable payment resume semantics, authenticated private-file access, shared cart reactivity, centralized feedback copy, ZaUI primitives, and a Tailwind-first styling boundary.

The original audit blockers F-001/F-002 have been remediated in the current working tree. The remaining release boundary is manual/provider verification, especially CSP origin inventory and real Zalo/PayOS/device behavior; the source-level reliability and DTO findings have been addressed below.

The most important conclusion is:

- Correct: payment finalization, PayOS reconciliation, payment resume, cart authority, attachment authorization, download entitlement, public product visibility, and DevAuth isolation are mostly backend-authoritative and structurally sound.
- Fixed in this hardening pass: production mock-payment access is denied, local type validation is authoritative, pagination/retry/telemetry/list-boundary paths are hardened, and buyer DTOs are minimized.
- Duplicated or debt-heavy: raw `any` at backend serialization boundaries, large mixed-responsibility page components, arbitrary visual values, floating `latest` dependencies, and stale SCSS metadata.
- Not fully verified: real Zalo device auth, browser simulator interactions, iOS safe-area behavior, PayOS/webhook reachability, private file behavior on real devices, production CORS, and integration tests requiring the guarded test database.

Final readiness: **READY FOR MANUAL DEVICE QA**. This is not a production approval: real Zalo, PayOS, CSP-origin and device/provider gates remain explicitly pending.

## 2. Scope

Audited source and configuration:

- `codemarket-zalo-miniapp/src/**`
- `codemarket-zalo-miniapp/package.json`
- `codemarket-zalo-miniapp/package-lock.json`
- `codemarket-zalo-miniapp/tsconfig.json`
- `codemarket-zalo-miniapp/vite.config.mts`
- `codemarket-zalo-miniapp/vite.build.config.mts`
- `codemarket-zalo-miniapp/tailwind.config.js`
- `codemarket-zalo-miniapp/postcss.config.js`
- `codemarket-zalo-miniapp/zmp-cli.json`
- `codemarket-zalo-miniapp/app-config.json`
- `codemarket-zalo-miniapp/index.html`
- Relevant Mini App-consumed controllers, DTOs, services, Prisma models and tests in `codemarket-backend/**`

In scope:

- Buyer marketplace, seller storefront, cart, checkout, PayOS QR/fallback, payment resume, orders, downloads, reviews, refunds, disputes, private attachments, auth, state/cache, UI/UX, responsive behavior, security boundaries, API contracts, and release verification.

Out of scope:

- Seller/Admin UI redesign, unrelated chat/admin audits, database migrations, dependency upgrades, deployment, real-money payment, real-Zalo login, and destructive test-database operations.

The current source is authoritative. Older handoff and audit documents were used only to locate areas for verification; claims were accepted only when confirmed in source or command output.

## 3. Repository / Build State

Before the report was created, the repository was on `feat/zalo-miniapp` at `19f1b82` with a clean worktree. No pre-existing Mini App changes were discarded. The only intended repository change from this audit is the new report itself: `codemarket-zalo-miniapp/MINIAPP_FULL_AUDIT.md`.

### Stack versions

| Package or tool | Manifest range | Installed resolution |
|---|---:|---:|
| React | `^18.3.1` | `18.3.1` |
| React DOM | `^18.3.1` | `18.3.1` |
| Vite | `^5.2.13` | `5.4.21` |
| TypeScript | not declared | no local `node_modules/.bin/tsc` |
| Tailwind CSS | `^3.4.3` | `3.4.19` |
| ZaUI `zmp-ui` | `latest` | `1.11.14` |
| ZMP SDK `zmp-sdk` | `latest` | `2.53.0` |
| ZMP Vite plugin | `latest` | `1.1.6` |
| QR library | `qrcode ^1.5.4` | `1.5.4` |
| State package | `jotai ^2.12.1` | `2.20.3` |
| Router | provided by `zmp-ui` (`ZMPRouter`, `AnimationRoutes`) | `zmp-ui 1.11.14` |

### Verification state

| Command | Result | Interpretation |
|---|---|---|
| `npm run check:styles` in Mini App | PASS | No app-owned SCSS/Sass source files detected. |
| `npm run build` with checked-in local env | EXPECTED FAIL | Production guard rejects the localhost API origin. This is a useful guard, not a source build error. |
| Production build with `VITE_API_BASE_URL=https://audit.invalid/api` and `VITE_MINI_APP_ENV=production` | PASS | Bundle builds; Vite reports a large JavaScript chunk of approximately 619 kB. |
| `npm run typecheck` | PASS | `typescript@5.7.2` is pinned in Mini App devDependencies; local `node_modules/.bin/tsc` exists and the command passes. |
| `npm run lint` | N/A | No Mini App lint script exists in `package.json`. |
| Backend `npm run build` | PASS | NestJS backend compiles. Prisma 7 config deprecation warning remains. |
| Backend `npx prisma validate` | PASS | Current Prisma schema validates. |
| Integration tests | NOT RUN | Guarded `TEST_DATABASE_URL` was not provided; no fallback to development DB was attempted. |
| `git diff --check` | PASS | No whitespace errors; a direct report scan also found zero trailing-whitespace lines. |

The build result must not be interpreted as real-device or provider verification. The default `.env` remains development-oriented and was not edited.

## 4. Architecture Map

```text
src/app.ts
  -> src/app/app.tsx
    -> AppShell
      -> ZaUI App
      -> SnackbarProvider
      -> MiniAppAuthProvider
      -> ZMPRouter
        -> AppErrorBoundary
        -> MobileHeader
        -> AppRouter / AnimationRoutes
        -> page modules
        -> BottomNav

Pages
  -> domain components and feature hooks
    -> services/* API modules
      -> services/api/client.ts
        -> authenticated REST API at /api
          -> NestJS controllers/services
            -> Prisma / PayOS / R2 / other backend providers
```

Responsibility map:

| Area | Current responsibility | Assessment |
|---|---|---|
| `src/app.ts` | ZMP stylesheet, global CSS, React root, app config | Clear entry point. |
| `src/app/*` | App composition and routes | Clear; router is centralized. |
| `src/components/layout/*` | Header, shell and bottom navigation | Good shell boundary. |
| `src/components/auth/*` | Protected route gate and auth indicators/prompts | Appropriate domain boundary. |
| `src/components/feedback/*` | Error, loading, empty, modal and Snackbar abstractions | Good shared feedback layer. |
| `src/components/marketplace/*` | Search, categories, images and product cards | Domain-specific compositions are appropriate. |
| `src/components/post-purchase/*` | Purchase actions, secure attachments and document downloads | Correct feature boundary, with some lifecycle complexity. |
| `src/pages/*` | Route orchestration, local UI state and feature composition | Generally understandable; checkout and seller/detail pages are large. |
| `src/services/*` | Auth, cart, checkout, marketplace and post-purchase API/domain helpers | Correct page-to-API direction. |
| `src/hooks/*` | Cross-cutting overlay behavior | Small and focused. |
| `src/utils/*` | Clipboard, format, route and status mapping | Correct shared utility location. |
| `src/css/globals.css` | Tailwind layers, tokens, safe area, scrollbar and scoped ZaUI overrides | Within the styling rule; see CSS findings. |

The only architectural concern is responsibility density in `checkout/index.tsx`, `sellers/detail.tsx`, and `products/detail.tsx`; this is a refactor candidate, not evidence for a rewrite.

## 5. Route Map

The route map below is taken from `src/app/router.tsx` and `src/constants/routes.ts`. Payment, purchases, secure downloads, reviews and auth are capabilities inside existing routes/services, not invented routes.

| Route | Page | Auth? | Purpose | Entry points | Exit paths | Error / empty / loading | Status |
|---|---|---|---|---|---|---|---|
| `/` | `pages/home/index.tsx` | No | Marketplace landing, search entry, categories and latest products | App open, bottom nav | Products, product detail, seller | Loading, error retry, empty product section | PASS WITH NOTES |
| `/products` | `pages/products/index.tsx` | No | Search, category filter, sort and paginated product grid | Home, bottom nav, direct link | Product detail, seller | Loading, error retry, category retry, empty result | PASS WITH NOTES |
| `/products/:id` | `pages/products/detail.tsx` | No | Public product detail, gallery, seller link, coupon display and review area | Product card, direct link | Seller, cart, products | Loading, not found, error retry, empty reviews | PASS WITH NOTES |
| `/sellers/:slug` | `pages/sellers/detail.tsx` | No | Public seller profile and seller product list | Product detail, direct link | Product detail, products | Separate seller/product loading and retry, empty products | PASS WITH NOTES |
| `/cart` | `pages/cart/index.tsx` | Yes | Persistent cart, remove, clear and checkout CTA | Bottom nav, product add action | Checkout, products, product detail | Loading, error retry, empty cart | PASS |
| `/checkout` | `pages/checkout/index.tsx` | Yes | New checkout and existing-order payment resume; coupon and PayOS UI | Cart, pending order detail | Orders, order detail, external PayOS only after tap | Loading, error retry, empty cart, status states, confirmation modal | PASS WITH NOTES |
| `/orders` | `pages/orders/index.tsx` | Yes | Buyer order history | Bottom nav, profile, post-payment | Order detail, products, refunds/disputes entry | Loading, error retry, bounded continuation, empty orders | PASS WITH NOTES |
| `/orders/:id` | `pages/orders/detail.tsx` | Yes | Order detail, payment action, purchased-item actions | Orders, checkout result, direct link | Checkout resume, download/review/refund/dispute | Loading, error retry, not found | PASS WITH NOTES |
| `/refunds` | `pages/refunds/index.tsx` | Yes | Refund request history | Profile, order actions | Refund detail | Loading, error retry, empty refunds | PASS WITH NOTES |
| `/refunds/:id` | `pages/refunds/detail.tsx` | Yes | Refund status/detail | Refund list, direct link | Refund list | Loading, error retry | PASS WITH NOTES |
| `/disputes` | `pages/disputes/index.tsx` | Yes | Dispute history | Profile, order actions | Dispute detail | Loading, error retry, empty disputes | PASS WITH NOTES |
| `/disputes/:id` | `pages/disputes/detail.tsx` | Yes | Dispute conversation and private attachment preview | Dispute list, direct link | Disputes | Loading, error retry, attachment errors inline/Snackbar | PASS WITH NOTES |
| `/profile` | `pages/profile/index.tsx` | Yes | Account summary, post-purchase navigation and logout/linking | Bottom nav | Orders, refunds, disputes, auth actions | Auth gate and action feedback | PASS WITH NOTES |
| `*` | `pages/not-found/index.tsx` | No | Unknown route recovery | Direct invalid link | Home | Empty state with home CTA | PASS |

Not separately routed by current source:

- Payment: embedded in `/checkout`.
- Purchases/secure download: actions and entitlement are embedded in order detail through `PurchaseActions` and secure download services.
- Reviews: eligibility and creation are embedded in the purchased product/order action flow.
- Auth: provider, `ProtectedPage`, `AuthPrompt` and Zalo/DevAuth adapters; no Mini App auth page route.

## 6. Feature / Business Flow Scorecard

This is a source-level scorecard. `PASS WITH NOTES` means the code path is coherent but has an identified release gate or non-blocking finding. It does not claim device/provider QA.

| Flow | Status | Risk | Notes |
|---|---|---|---|
| Auth | PASS WITH NOTES | Medium | Server-verified Zalo token and protected routes are present; real Zalo login not executed. |
| Browse | PASS WITH NOTES | Low | Home, products, detail and seller navigation are wired; direct routes load from API. |
| Search / Filter | PASS WITH NOTES | Low | URL state, cancellation and query identity now protect initial and load-more requests. |
| Product Detail | PASS WITH NOTES | Low | Public visibility is server-filtered; gallery and review empty states exist. |
| Seller | PASS WITH NOTES | Low | Public seller and product endpoints filter approved/active data; manual responsive QA pending. |
| Cart | PASS | Low | Shared external cart store updates badge and page mutations without tab switching. |
| Checkout | PASS WITH NOTES | Medium | Server pricing/idempotency are present; provider/device verification remains. |
| Coupon | PASS WITH NOTES | Medium | Reservation/consumption is backend-authoritative; user-facing validation depends on API response. |
| Payment | PASS WITH NOTES | Medium | PayOS authority/reconciliation and production mock guard are covered; real provider verification remains. |
| Payment Resume | PASS WITH NOTES | High | Existing order and active intent are reused; real PayOS restart/recovery is untested. |
| Orders | PASS WITH NOTES | Low | Ownership is enforced and responses are bounded/paginated with Mini App continuation. |
| Download | PASS WITH NOTES | Low | Entitlement precedes stream and started telemetry follows stream preparation; completion telemetry remains a future enhancement. |
| Reviews | PASS WITH NOTES | Low | Eligibility and creation are server-backed; edit/delete is not implemented in Mini App scope. |
| Refund | PASS WITH NOTES | Low | Backend lifecycle/ownership and list continuation are present; real-device UX remains pending. |
| Dispute | PASS WITH NOTES | Low | Participant checks, private attachments, retry and buyer-safe DTO are covered; device viewer QA remains pending. |
| Attachments | PASS WITH NOTES | Low | Blob/object URL/ImageViewer lifecycle is explicit; real iOS/Zalo file QA is pending. |
| Account | PASS WITH NOTES | Medium | Logout clears auth/cart/checkout attempt state; auth/session UX depends on runtime behavior. |

## 7. Business Flow Findings

### Journey map

| Journey | Start | Continue | Recover | Complete | Error handling | Assessment |
|---|---|---|---|---|---|---|
| A - Browse | App open -> Home | Search/category -> Products -> Detail -> Seller | Direct route reload fetches from backend | User reaches product or storefront | Home/products/detail/seller/category have normalized error/retry states | PASS WITH NOTES |
| B - Cart | Add from product/card | Shared cart state -> Cart | Auth gate and API retry; mutations preserve cache updates | Remove, clear or checkout | Mutation Snackbar; cart load retry | PASS |
| C - Checkout | Cart -> Checkout | Server cart, coupon, summary, create order | Idempotency key and server revalidation | Pending order created without trusting client total | Inline coupon errors, page error, mutation feedback | PASS WITH NOTES |
| D - Payment | Pending order -> checkout payment | Existing PayOS intent, QR/status/reconcile | Reload/resume, explicit retry after terminal provider state | Webhook/reconcile finalizes order | Status error and payment action copy; production mock route denied | PASS WITH NOTES |
| E - Resume payment | Leave pending payment | Orders -> detail -> shared checkout `orderId` | Active payment reused; expired payment reconciled | Same order reaches paid state | Retry and conflict messages | PASS WITH NOTES |
| F - Paid purchase | Paid order | Order detail -> purchase action | Direct order reload and backend entitlement | Download/review/refund/dispute action | Snackbar/inline action errors | PASS WITH NOTES |
| G - Review | Eligible purchased item | Eligibility -> review form -> create | API retry by user action is limited to action repeat | Review created | Inline validation and Snackbar | PASS WITH NOTES |
| H - Refund | Paid item -> refund action | Form -> confirmation -> persistent request | Request is idempotent/duplicate guarded server-side; detail has retry on load failure | Request appears in list/detail | Inline form errors and Snackbar | PASS WITH NOTES |
| I - Dispute | Eligible item -> dispute form | Description/files -> confirmation -> detail | Private attachment endpoint and Blob viewer | Dispute/conversation visible | Detail retry plus inline/Snackbar attachment feedback | PASS WITH NOTES |
| J - Seller storefront | Product -> seller | Public seller profile -> seller products -> detail | Direct slug route fetch | User returns to a product | Seller/product retry states | PASS WITH NOTES |
| K - App restart | Cart/auth/pending order/detail | Native storage and backend refetch | Auth refresh, order/payment recovery, cart refresh | User resumes safely | Environment/device behavior untested | PASS WITH NOTES |

### [CRITICAL] F-001 - Production-accessible mock payment can mark orders paid

Status: **FIXED** — production runtime/controller guards now return not-found, and `test/unit/payments-mock-production.spec.ts` proves the service is not invoked under `NODE_ENV=production`.

Area:
Financial security and payment state authority.

Files:
`codemarket-backend/src/payments/payments.controller.ts:34-44`; `codemarket-backend/src/payments/payments.service.ts:55-150`.

Evidence:
The authenticated `POST /payments/mock` controller has `JwtAuthGuard` but no environment guard. `payMock` accepts an authenticated order owner, accepts `shouldSucceed`, creates a mock success payment, and updates an order from `pending` or `cancelled` to `paid`.

Current behavior:
Any authenticated user who can reach the deployed API can submit the mock endpoint and request a successful payment transition. The Mini App does not call this endpoint, but the endpoint remains part of the backend financial surface.

Expected:
Mock payment must be unreachable in production, or be removed from the production module/build. Only verified PayOS webhook/reconciliation paths may finalize a production order.

Risk:
An attacker can obtain paid-order entitlements, downloads, sales/wallet effects, coupon consumption and downstream notifications without paying. A cancelled-order path also exercises late-payment behavior without an external payment proof.

Root cause:
The development-only intent is documented in context but is not enforced at controller/module/runtime boundary.

Recommended fix:
Gate registration and execution on a server-side development/test environment, or delete the route from production builds. Add an integration test that proves a production-configured application returns 404/disabled behavior and cannot mutate order/payment state through this route.

Fix scope:
Small.

Regression risk:
Medium.

Dependencies:
Backend environment policy, integration test harness, and release configuration. No Mini App change is required for the immediate containment.

### [HIGH] F-002 - Typecheck command is false-green in a clean Mini App install

Status: **FIXED** — Mini App now pins `typescript@5.7.2`; `node_modules/.bin/tsc` exists and `npm run typecheck` passes.

Area:
Build and release verification.

Files:
`codemarket-zalo-miniapp/package.json`; `codemarket-zalo-miniapp/tsconfig.json`.

Evidence:
`package.json` defines `typecheck: "tsc --noEmit"`, but `typescript` is not declared in dependencies/devDependencies and `node_modules/.bin/tsc` is absent. The observed `npm run typecheck` exited 0 through an external shim/global command rather than a repository-pinned compiler.

Current behavior:
A clean install cannot prove that the Mini App source typechecks. CI or a developer machine may report success based on an unrelated global executable or shim.

Expected:
The repository must install and invoke a pinned local TypeScript compiler, and CI must fail when type errors are present.

Risk:
Release checks can miss broken imports, incompatible ZaUI types, invalid DTO assumptions and strict-mode regressions.

Root cause:
The script exists without its toolchain dependency and no CI guard verifies the local binary.

Recommended fix:
Add a compatible pinned `typescript` devDependency and lockfile entry, then verify `npm exec --no -- tsc --noEmit` or the local binary in CI. Keep the strict compiler settings and add a clean-install check.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
TypeScript version compatibility with Vite/ZMP types and package-lock regeneration.

### [MEDIUM] F-003 - Product load-more can append a response for an older query

Status: **FIXED** — load-more requests use an AbortController and query-version identity checks before mutating state.

Area:
Async race and marketplace state.

Files:
`codemarket-zalo-miniapp/src/pages/products/index.tsx:114-145`.

Evidence:
Initial query loads use an `AbortController` and a debounced effect, but `loadMore` calls `getProducts` without a signal or request identity. The callback reads mutable `search`, `category`, `sort`, `page` and appends its response when it resolves.

Current behavior:
If a user triggers load-more and then changes search/category/sort before the old response returns, the old page can append into the new result set or update `page`/`hasNext` for the wrong query.

Expected:
Each result must be associated with the query key and page that initiated it. Stale responses must be ignored or cancelled.

Risk:
Mixed product results, incorrect pagination controls, confusing navigation and duplicated requests.

Root cause:
The initial-load effect has lifecycle protection, but pagination was added through a separate path without the same cancellation/request identity contract.

Recommended fix:
Use a query-generation ref and `AbortController` for pagination, or centralize list loading in a feature hook that owns query identity. Do not append or update pagination metadata after query invalidation.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Marketplace API signal support, list UX decisions for retry, and manual rapid-query testing.

### [MEDIUM] F-004 - Category API failures are silently hidden

Status: **FIXED** — category failures render normalized error copy with an in-place `Thử lại` action.

Area:
Marketplace loading and feedback.

Files:
`codemarket-zalo-miniapp/src/pages/products/index.tsx:61-67`; `codemarket-zalo-miniapp/src/pages/home/index.tsx`.

Evidence:
The products page starts `getCategories(controller.signal)` and ends with `.catch(() => undefined)`. No category-specific error state, retry action or diagnostic state is set.

Current behavior:
The product page can render without category chips while the user receives no indication that category data failed. Home similarly has no independent category error state.

Expected:
A non-critical category failure should either show a compact retryable message or clearly communicate that filters are temporarily unavailable while keeping products usable.

Risk:
Silent loss of a primary browse/filter affordance and harder support diagnosis.

Root cause:
Category loading is treated as optional without an explicit UI state model.

Recommended fix:
Track category loading/error independently, provide a compact retry action, and preserve already loaded products. Abort errors should remain silent.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
Shared feedback copy and a decision whether Home needs the same compact state.

### [MEDIUM] F-005 - Refund and dispute detail load failures have no retry

Status: **FIXED** — both detail pages expose retry actions and request-version guards for stale responses.

Area:
Post-purchase recovery UX.

Files:
`codemarket-zalo-miniapp/src/pages/refunds/detail.tsx:17-20`; `codemarket-zalo-miniapp/src/pages/disputes/detail.tsx:92-101`.

Evidence:
Both pages render `ErrorState` with `message` only. `ErrorState` renders a retry button only when `onRetry` is supplied. Their list pages and order detail do pass retry callbacks, so this is an inconsistent detail-page implementation.

Current behavior:
After a transient network/server failure, the user sees an error state and must navigate away and back to retry.

Expected:
All initial-load detail failures should provide an in-place retry action and retain the route ID.

Risk:
Users can be stranded while tracking a financial/refund/dispute case, especially from a deep link.

Root cause:
The detail effects are written as one-line fire-and-set handlers instead of a shared load lifecycle with retry state.

Recommended fix:
Extract stable `load` callbacks, pass `onRetry={load}`, and make effect cleanup/request identity explicit while preserving the existing generic error normalization.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
None beyond focused page tests/manual retry verification.

### [MEDIUM] F-006 - Dispute serialization includes unnecessary PII and internal relations

Status: **FIXED** — buyer dispute payloads now use an explicit safe projection; buyer DTO unit coverage asserts emails and raw author relations are absent.

Area:
Data minimization and API DTO boundary.

Files:
`codemarket-backend/src/disputes/disputes.service.ts:512-548`; `codemarket-backend/src/disputes/disputes.service.ts:603-628`.

Evidence:
The common include selects buyer email, buyer username, resolver email and comment-author email. `serialize` begins with `...dispute`, so selected relationship objects can be returned in the buyer-facing response even though the Mini App only needs participant-safe display data and comment sender label.

Current behavior:
The same broad include/serializer is used across buyer, seller and Admin paths, and the serializer spreads the database-shaped object before adding public attachment metadata.

Expected:
Each role should receive an explicit DTO containing only fields required by that role. Buyer responses should not include buyer/resolver email or raw author relations.

Risk:
Unnecessary exposure of account identifiers and accidental future exposure when include fields are expanded. This is not currently an attachment IDOR based on the observed participant check, but it is avoidable PII surface.

Root cause:
Database include shape and transport DTO shape are coupled through object spread.

Recommended fix:
Define role-specific selects/serializers. Keep `senderName` as an explicitly derived field and remove email/author/buyer/resolver relation objects from buyer DTOs. Add response-shape tests for buyer and seller roles.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Backend consumers outside the Mini App must be checked before narrowing shared serializers.

### [MEDIUM] F-007 - Download count and log are committed before the file stream succeeds

Status: **FIXED** — R2/local stream preparation occurs before the download row and product counter transaction; the event is documented as stream-start telemetry.

Area:
Secure downloads and telemetry correctness.

Files:
`codemarket-backend/src/downloads/downloads.service.ts:95-143`.

Evidence:
`prepareDownload` verifies entitlement, then creates a `download` row and increments `product.downloadCount` at lines 119-134. Only after that does it call R2/file-system stream preparation at lines 136-161.

Current behavior:
Missing files, R2 errors, stream setup failures or later stream failures can leave a successful-looking download record and incremented count.

Expected:
Authorization must happen before access, but telemetry should represent a defined event such as stream acquisition or completed transfer. Failed preparation must not increment the count.

Risk:
Inflated seller/product analytics, misleading audit records and difficult reconciliation when storage is unavailable. Entitlement itself remains guarded.

Root cause:
The service combines authorization, telemetry and stream preparation in a single method without defining the download event boundary.

Recommended fix:
Prepare/validate the stream first, then record a `started` event only after stream acquisition, or introduce explicit started/completed/failed telemetry with a documented metric definition. Preserve the entitlement query and avoid moving storage calls into a long database transaction.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Analytics semantics, stream lifecycle instrumentation and possible schema/event changes.

### [MEDIUM] F-008 - Orders are unbounded and refund/dispute lists ignore continuation

Status: **FIXED** — orders now return bounded page metadata; Mini App orders, refunds and disputes expose continuation/load-more UX.

Area:
Pagination and bounded client data.

Files:
`codemarket-backend/src/orders/orders.service.ts:336-350`; `codemarket-backend/src/orders/orders.controller.ts:28-33`; `codemarket-zalo-miniapp/src/services/post-purchase/api.ts` refund/dispute list methods.

Evidence:
Buyer orders use `findMany` with no `skip`, `take`, query DTO or `hasNext`. Mini App refund and dispute APIs request `page: 1, limit: 50` and expose `hasNext`, but the pages do not load subsequent pages.

Current behavior:
History responses grow without a server bound for orders. Refund/dispute lists silently show only the first 50 records when more exist.

Expected:
All list endpoints should have a bounded response and a deliberate pagination/load-more or bounded-history UX. If the business intentionally caps history, the contract should state that explicitly.

Risk:
Increasing payload and render cost for long-lived accounts, incomplete case history and hidden active requests.

Root cause:
Pagination was implemented for products/seller products but not consistently carried through post-purchase domains.

Recommended fix:
Add validated pagination DTOs and stable ordering to orders, then add continuation UX or a documented cap for refunds/disputes. Test `hasNext` behavior and deep lists.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
API contract changes, list UX, and backend integration coverage.

### [MEDIUM] F-009 - CSP is much broader than the observed runtime needs

Status: **PENDING MANUAL QA** — no speculative CSP tightening was applied; Simulator/Zalo/PayOS origin inventory is required before safely narrowing directives.

Area:
Browser security policy.

Files:
`codemarket-zalo-miniapp/index.html:5-8`.

Evidence:
The policy uses `default-src * 'self' 'unsafe-inline' 'unsafe-eval' data: gap: content:` while `img-src` separately includes `self`, `data`, `blob`, `http`, and `https`.

Current behavior:
The Mini App allows broad sources and unsafe script/style capabilities. `blob:` for local private attachment images is justified, but the default policy is not least-privilege.

Expected:
The policy should enumerate the actual script, style, connect, image, font and frame origins required by Vite/ZMP/Zalo/remote product images/PayOS as verified in the target runtime.

Risk:
An injection or compromised remote resource has a wider execution/loading surface. Tightening without runtime verification could break the Mini App, so this is a separate security-hardening task.

Root cause:
The policy was widened to support embedded runtime and remote media without a source inventory.

Recommended fix:
Inventory actual network/runtime requirements in Simulator and Zalo, then narrow directives incrementally. Retain `blob:` only for the secure viewer requirement and do not add arbitrary origins during attachment fixes.

Fix scope:
Medium.

Regression risk:
High.

Dependencies:
ZMP runtime documentation, production CDN/API origins, PayOS fallback behavior and real-device smoke tests.

### [MEDIUM] F-010 - Order response shape exposes more internal fields than the Mini App needs

Status: **FIXED** — buyer order serialization omits user/internal fields, raw seller user IDs, coupon internals and file metadata; buyer DTO coverage added.

Area:
Data minimization and contract hygiene.

Files:
`codemarket-backend/src/orders/orders.service.ts:23-67`; `codemarket-backend/src/orders/orders.service.ts:444-506`.

Evidence:
The shared include selects seller `userId` and product file metadata. The serializer returns `sellerId`, coupon identifiers/type/value, `userId`, `user`, and raw seller relation data. Payment serialization is intentionally safer than raw provider data, but the order DTO still mixes buyer presentation and internal identifiers.

Current behavior:
Buyer order responses contain fields that are not required to render order status, payment action, purchased-item actions or seller display.

Expected:
Buyer order DTOs should be explicit and minimal: stable order/item identifiers needed by actions, snapshots needed for display, safe seller summary, safe refund summary and safe payment presentation only.

Risk:
Unnecessary internal ID exposure and future accidental leakage when shared relation includes evolve. This is a minimization issue, not evidence that buyer authorization is bypassed.

Root cause:
Shared serializer spread/field selection serves multiple roles and historical consumers.

Recommended fix:
Create buyer-safe and seller/admin-specific DTO serializers; remove unused fields from buyer responses after consumer inventory. Add contract snapshots for payment/order resume responses.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Frontend/backend consumer inventory and API contract tests.

### [LOW] F-011 - Floating `latest` dependency ranges reduce reproducibility

Status: **FIXED** — `zmp-sdk`, `zmp-ui` and `zmp-vite-plugin` are pinned to reviewed lockfile resolutions.

Area:
Dependency and release hygiene.

Files:
`codemarket-zalo-miniapp/package.json:24-26`; `codemarket-zalo-miniapp/package-lock.json`.

Evidence:
`zmp-sdk`, `zmp-ui` and `zmp-vite-plugin` use the `latest` range. The lockfile currently resolves `zmp-sdk 2.53.0`, `zmp-ui 1.11.14` and `zmp-vite-plugin 1.1.6`.

Current behavior:
A future lockfile refresh can change the ZMP runtime/UI toolchain without an explicit compatibility decision.

Expected:
Runtime-critical packages use reviewed ranges or exact versions with a changelog/compatibility check.

Risk:
Unexpected build/runtime or ZaUI API changes during install/update.

Root cause:
Template-style `latest` ranges remain after the project moved into a production-hardening phase.

Recommended fix:
Pin or tightly bound the packages in a dedicated dependency maintenance change; do not combine this with business fixes.

Fix scope:
Small.

Regression risk:
Medium.

Dependencies:
ZMP/ZaUI compatibility review and lockfile regeneration.

### [LOW] F-012 - ZMP configuration still advertises SCSS after the Tailwind migration

Status: **FIXED** — obsolete `cssPreProcessor: "scss"` metadata was removed; style check remains clean.

Area:
Configuration consistency.

Files:
`codemarket-zalo-miniapp/zmp-cli.json:1-10`; `codemarket-zalo-miniapp/src/css/globals.css`.

Evidence:
`zmp-cli.json` retains `cssPreProcessor: "scss"`, while the style check reports no app-owned SCSS/Sass files and the source uses `globals.css` plus Tailwind utilities.

Current behavior:
Tooling metadata suggests an obsolete styling path and can mislead future scaffolding or maintenance work.

Expected:
Configuration should describe the active styling pipeline, or the retained value should be documented as required by ZMP tooling.

Risk:
Low functional risk; moderate onboarding and accidental legacy-style risk.

Root cause:
The migration removed source SCSS but did not reconcile all CLI metadata.

Recommended fix:
Verify whether the ZMP CLI requires the field, then remove/update it in a configuration-only change if safe.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
ZMP CLI schema/documentation.

### [LOW] F-013 - Currency formatter can render negative zero

Status: **FIXED** — formatter normalizes `-0`; a Vitest regression test passes.

Area:
Formatter consistency.

Files:
`codemarket-zalo-miniapp/src/utils/format.ts`.

Evidence:
The current currency formatter preserves the sign of JavaScript `-0`, producing a display equivalent to `-0 VND` for a negative-zero input.

Current behavior:
Rounded or calculated values that become `-0` can show a negative sign even though the amount is zero.

Expected:
Normalize `Object.is(value, -0)` to zero before formatting.

Risk:
Minor trust/polish issue in totals, discounts or refund amounts.

Root cause:
Formatting delegates to numeric formatting without negative-zero normalization.

Recommended fix:
Normalize negative zero in the shared formatter and add a focused unit test.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
None.

### [LOW] F-014 - Repeated arbitrary Tailwind values make visual tokens drift

Status: **FIXED WITH NOTES** — repeated spacing, radius, size and typography values now use project Tailwind tokens; one-off art-directed values remain intentionally local.

Area:
Tailwind/design-token maintenance.

Files:
`codemarket-zalo-miniapp/src/pages/home/index.tsx`; `codemarket-zalo-miniapp/src/pages/products/detail.tsx`; `codemarket-zalo-miniapp/src/pages/profile/index.tsx`; `codemarket-zalo-miniapp/src/pages/checkout/index.tsx`.

Evidence:
The source uses recurring one-off values such as `rounded-[14px]`, `rounded-[10px]`, `p-[18px]`, `text-[22px]`, `h-[50px]`, and custom color/shadow literals alongside project tokens such as `rounded-mini-*` and `shadow-mini-*`.

Current behavior:
The UI is broadly consistent, but new screens can copy slightly different values instead of using the existing scale.

Expected:
Repeated values should use existing tokens; genuinely expressive hero/geometry values should remain local and documented by context.

Risk:
Slow visual divergence and harder global refinement, not an immediate user blocker.

Root cause:
Tailwind migration preserved some design-specific literals and did not classify them into reusable tokens.

Recommended fix:
Group only repeated values into the existing Tailwind theme; leave unique hero/art-direction values alone. Avoid creating a large design system.

Fix scope:
Small.

Regression risk:
Low.

Dependencies:
Visual snapshot/manual viewport comparison.

### [LOW] F-015 - Large pages mix orchestration, business actions and presentation

Status: **PARTIALLY FIXED** — behavior-preserving feature hooks now own the async/business orchestration for checkout, product detail, seller storefront, dispute detail, cart, order detail and refund flows. Remaining presentation density is intentional and tracked in the final refactor report.

Area:
Maintainability and testability.

Files:
`codemarket-zalo-miniapp/src/pages/checkout/index.tsx`; `codemarket-zalo-miniapp/src/pages/sellers/detail.tsx`; `codemarket-zalo-miniapp/src/pages/products/detail.tsx`; `codemarket-zalo-miniapp/src/pages/disputes/detail.tsx`; `codemarket-zalo-miniapp/src/pages/cart/index.tsx`; `codemarket-zalo-miniapp/src/pages/orders/detail.tsx`; and refund pages.

Evidence:
Checkout owns cart/order/payment loading, PayOS state, polling/status, coupon mutations, clipboard feedback, cancellation confirmation and multiple render branches in one route module. Seller/product detail pages combine API lifecycle, responsive composition and domain sections.

Current behavior:
Before this refactor, the flows worked through shared API/services, but changes required reading large components and cross-checking UI, mutation and navigation state together. The current tree moves those lifecycle boundaries into focused domain hooks while preserving page composition.

Expected:
Page modules should orchestrate feature hooks and domain sections while retaining one clear owner for each state machine.

Risk:
Future changes can introduce stale closures, duplicated feedback or inconsistent loading behavior.

Root cause:
Incremental feature phases added responsibilities to already-working route components.

Recommended fix:
Continue incrementally only where a new responsibility boundary is evidenced; this pass extracted the payment/coupon lifecycle, product/seller data lifecycles, cart/order/refund loading and dispute detail data lifecycle. Preserve existing APIs and server invariants.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Focused tests and behavior snapshots before moving state ownership.

### [INFO] F-016 - Purchases, download and auth are intentionally capability flows, not routes

Status: **ACCEPTED** — contextual capability flow is intentional and verified in the current route map.

Area:
Scope and information architecture.

Files:
`codemarket-zalo-miniapp/src/app/router.tsx`; `codemarket-zalo-miniapp/src/pages/orders/detail.tsx`; `codemarket-zalo-miniapp/src/services/auth/*`.

Evidence:
The router defines no `/purchases`, `/downloads` or `/auth` page. Purchase actions live in order detail, secure file calls live in post-purchase services, and auth is managed by the provider/protected-page flow.

Current behavior:
Users reach these capabilities contextually rather than through separate top-level destinations.

Expected:
This is acceptable if contextual discovery remains intentional and product requirements do not require a dedicated library/auth route.

Risk:
No current defect. A future request for a purchase library should add a route deliberately rather than treating its absence as a broken hidden route.

Root cause:
Scope choice recorded in current architecture.

Recommended fix:
No action for this audit; document any future information-architecture decision before adding navigation.

Fix scope:
None.

Regression risk:
Low.

Dependencies:
Product requirements only.

### [INFO] F-017 - Runtime/device verification remains an explicit release gate

Status: **PENDING MANUAL QA** — source/build verification is complete, but Simulator and real-device/provider execution was not available.

Area:
Verification boundary.

Files:
`codemarket-zalo-miniapp/index.html`; `codemarket-zalo-miniapp/src/services/zalo/runtime.ts`; `codemarket-zalo-miniapp/src/components/post-purchase/secure-image-viewer.tsx`.

Evidence:
Source contains Zalo-runtime branches, Blob/object URL attachment handling, safe-area CSS and external PayOS opening, but no Browser Simulator or real-device execution was available in this audit.

Current behavior:
Static/build checks pass for supported configurations, while runtime-specific behavior is unverified.

Expected:
Release sign-off must record simulator and real-device results separately from source/build results.

Risk:
Unseen differences in clipboard permissions, Zalo auth, safe area, Blob downloads, viewer geometry, external webview and iOS file handling.

Root cause:
Environment/tool availability, not a confirmed source bug.

Recommended fix:
Execute the manual QA matrix in Section 20 before production or Zalo review.

Fix scope:
Medium.

Regression risk:
Medium.

Dependencies:
Browser Simulator, real Zalo devices, valid backend/PayOS environment and test accounts.

## 8. Payment / Financial Audit

### Order and payment state matrix

The backend order enum is `pending | paid | cancelled | refunded`; payment status is `pending | success | failed | cancelled`. The Mini App-facing payment action is `RESUME | RETRY | NONE`.

| Order state | Payment condition | UI/action | Forbidden action | Assessment |
|---|---|---|---|---|
| `pending` | Active PayOS payment with non-terminal provider state | `RESUME` -> Continue payment; existing QR/link reused | Blindly create another link | PASS |
| `pending` | Expired/terminal PayOS payment and coupons still valid | `RETRY` -> reconcile first, then create a new authorized link | Treat return URL/click as proof | PASS WITH NOTES |
| `pending` | No active payment and retry not allowed | `NONE`; status/error/recovery path should be explicit | Create payment without server authorization | AMBIGUITY TO TEST |
| `paid` | Any prior payment record | `NONE`; purchased actions | Payment CTA or second settlement | PASS |
| `cancelled` | No active payable order | `NONE`; no active QR | Client-side reactivation | PASS |
| `cancelled` | Late verified PayOS payment | Backend late-payment refund/reconciliation path | Silently grant or discard funds | PASS WITH NOTES |
| `refunded` | Terminal refund outcome | Refund status and purchased-action restrictions as returned | New payment/resume CTA | PASS WITH NOTES |

Evidence for action derivation is in `codemarket-backend/src/orders/orders.service.ts:476-505` and payment creation/resume handling in `codemarket-backend/src/payments/payments.service.ts:340-470`.

### Invariant review

- Frontend does not set `paid`; it requests order/payment operations and consumes backend status.
- Checkout total, item snapshots, coupon validation and order creation are server-side.
- Existing-order checkout uses `orderId` and does not recalculate from the current cart.
- PayOS status is verified/reconciled server-side; the frontend cannot finalize payment from a button click or return URL.
- PayOS creation reuses active payment and uses an intent claim/lock before creating a new link.
- Webhook and reconciliation call the same idempotent finalization path; amount/order-code/provider identifiers are checked before finalization (`payments.service.ts:701-758`).
- Cart cleanup, coupon reconciliation, sale transaction and late-payment refund behavior remain in backend finalization paths.
- The former F-001 exception is now guarded at both controller and service boundaries; production requests receive not-found and cannot create a mock success payment.

### Duplicate payment audit

| Scenario | Source behavior | Result |
|---|---|---|
| Double checkout submit | UI `creating` state plus backend checkout idempotency key | Protected with notes; UI test needed. |
| Refresh payment page | Existing `orderId` loads persisted order/payment | No blind creation; PASS WITH NOTES. |
| Resume pending order | `RESUME` action and active payment reuse | Correct; PASS. |
| Double retry | Backend intent claim/conditional update and UI loading | Correct in design; concurrent integration test pending. |
| Two tabs | Backend order/payment locking and intent uniqueness | Strong backend boundary; browser multi-tab test pending. |
| Webhook plus manual refresh | Reconcile and webhook use guarded finalization | Correct in design; provider test pending. |
| Expired payment retry | Reconcile provider state before creating link | Correct; coupon reservation preservation is explicit. |
| Mock payment | Production controller/service guard rejects the endpoint; dev/test delegation is unit-tested | FIXED F-001. |

No frontend evidence was found that trusts a PayOS return URL, accepts a client amount as authority, reapplies a coupon during resume, or finalizes an order after opening an external URL.

## 9. Auth / Authorization Audit

### Authentication

- Zalo auth uses a server-verified Zalo access token through backend Zalo provider services; the client does not supply a user ID/name as authority.
- Mini App access/refresh tokens are stored through `zmp-sdk nativeStorage`; browser `sessionStorage` is enabled only for the development browser adapter and memory fallback remains available.
- `ApiClient` attaches bearer auth, has a single-flight refresh promise, retries a non-auth request once after refresh, and invokes session-expiry UX when refresh fails (`src/services/api/client.ts:46-160`).
- Logout clears auth storage, cart cache and checkout attempt state (`src/services/auth/auth-context.tsx`).
- `ProtectedPage` gates cart, checkout, orders, refunds, disputes and profile; public marketplace routes remain accessible.
- DevAuth frontend selection requires `import.meta.env.DEV`, `VITE_ENABLE_DEV_AUTH=true` and non-Zalo runtime (`src/services/auth/adapters/create-auth-adapter.ts:6-12`).
- Backend DevAuth controller is registered only for `NODE_ENV=development` and independently returns not-found outside development (`codemarket-backend/src/auth/auth.module.ts:12-24`; `dev-auth.controller.ts:24-32`).

Assessment: **PASS WITH NOTES**. The boundary is strong; real-Zalo/device verification remains a release gate.

### Authorization matrix

| User-controlled identifier | Backend authority observed | Assessment |
|---|---|---|
| `productId` / product slug | Public product visibility filters approved product, approved seller and active user; product detail loads server-side | PASS |
| `sellerId` / seller slug | Public seller profile/product queries require approved seller and active user | PASS |
| `orderId` | Buyer ownership check in orders/payments; seller scoped item view; admin role guard | PASS |
| `paymentIntentId` | Mini App does not submit raw intent key; backend binds payment to order/user and locks intent | PASS WITH NOTES |
| `refundId` | Buyer `getMine` and request path are authenticated/owner scoped; admin routes use role guard | PASS |
| `disputeId` | `assertCanView` checks buyer, approved seller ownership or admin; comments use `authorRole` checks | PASS |
| `attachmentId` | Dispute attachment route is behind auth and participant check before binary response | PASS |
| `productFileId` | Download entitlement requires a paid order item for the same authenticated user and excludes completed refunds | PASS |

Frontend IDs are not treated as a security boundary. No IDOR was confirmed in the audited Mini App-consumed paths. F-006 and F-010 are minimization issues, not authorization bypass findings.

## 10. State / Cache / Reactivity Audit

### Authority inventory

| Domain | Authority | Storage/cache | Assessment |
|---|---|---|---|
| Auth | `MiniAppAuthProvider` + backend session | ZMP native storage, dev-only session storage, memory fallback | Good single owner. |
| Cart | `src/services/cart/state.ts` external store plus API refresh | In-memory shared cache | Good: Cart and BottomNav subscribe to the same store. |
| Products/categories | Page local state and URL query | No global product cache | Acceptable for current scope; pagination uses cancellation/request identity. |
| Payment | Backend order/payment state; checkout local presentation | Durable backend order/payment, in-memory/session checkout attempt | Good authority; real restart QA pending. |
| Orders | Backend list/detail | Page-local state, no shared query cache | Correct; refetches on route mount and uses bounded page metadata. |
| Refund/dispute | Backend list/detail | Page-local state | Correct authority; bounded continuation and detail retry are exposed. |
| Favorites | None | No model/endpoint/current feature | Intentionally deferred; do not invent client-only authority. |

### Cart reactivity

The conceptual flow is correct:

```text
add/remove/clear mutation
  -> cart API result
    -> shared cart store/cache update
      -> Cart page subscription + BottomNav subscription
        -> immediate item/badge update without tab switch
```

`BottomNav` reads `getCachedCart`, derives `getCartCount`, subscribes with `useSyncExternalStore`, and refreshes once for authenticated users without a cache. The active cart tab still renders the badge. Mutation success/error uses the shared Snackbar abstraction.

Cache/invalidation conclusions:

- Cart mutations update the shared cache and badge.
- Payment success clears cart through the existing checkout/finalization path and clears client state on logout.
- Orders/refunds/disputes are refetched on their list/detail route mount; no stale global order cache was found.
- Review creation does not appear to optimistically update product rating; the current flow can rely on a later detail refetch, but this should be confirmed as a product requirement.
- Product list query state is URL-backed and load-more now uses request cancellation/version identity to prevent cross-contamination.

## 11. API / Backend Contract Audit

### Mini App-consumed contract matrix

| Method | Route | Auth | Request | Response/semantics |
|---|---|---|---|---|
| `GET` | `/products` | No | Search/category/sort/page/limit | Paginated public products; approved/active visibility. |
| `GET` | `/products/categories` | No | None | Active categories. |
| `GET` | `/products/:slug` | No | Slug | Public product with safe images/coupons/reviews. |
| `GET` | `/sellers/:slug` | No | Slug | Public approved seller summary. |
| `GET` | `/sellers/:slug/products` | No | Search/filter/page/limit | Paginated approved seller products. |
| `GET` | `/cart` | Yes | None | Current authenticated cart. |
| `POST` | `/cart/items` | Yes | Product ID | Server validates product/self-purchase/business rules and returns cart. |
| `DELETE` | `/cart/items/:itemId` | Yes | Item ID | Owner-scoped removal and cart response. |
| `DELETE` | `/cart` | Yes | None | Owner-scoped clear and cart response. |
| `POST/DELETE` | `/cart/items/:itemId/coupon` | Yes | Coupon code / item ID | Server reservation and recalculated cart. |
| `POST` | `/orders` | Yes | Idempotency key | Server-authoritative order from current cart. |
| `GET` | `/orders` | Yes | `page`, `limit` (bounded) | Buyer-safe paginated order list with continuation metadata. |
| `GET` | `/orders/:id` | Yes | Order ID | Owner/scoped order detail with safe payment action. |
| `POST` | `/payments/payos/create` | Yes | Order ID | Reuse/create PayOS presentation after server checks. |
| `GET` | `/payments/orders/:id/status` | Yes | Order ID | Server payment/order state. |
| `POST` | `/payments/orders/:id/reconcile` | Yes | Order ID | Provider status verification and guarded finalization. |
| `POST` | `/orders/:id/cancel` | Yes | Order ID | Buyer cancellation of unpaid order. |
| `GET` | `/downloads` | Yes | None | Paid products/files without storage keys. |
| `GET` | `/downloads/products/:productId` | Yes | Product ID | Entitled active files. |
| `GET` | `/downloads/files/:fileId` | Yes | Product file ID | Authenticated binary stream. |
| `GET/POST` | `/products/:productId/reviews` and `/eligibility` | Yes for buyer actions | Product ID, rating/content | Eligibility and server-authorized review creation. |
| `GET/POST` | `/refunds`, `/refunds/:id` | Yes | Refund query/request | Buyer-scoped refund lifecycle. |
| `GET/POST` | `/disputes/mine`, `/disputes/:id`, `/disputes` | Yes | List ID or multipart form | Buyer-scoped dispute and private attachments. |
| `GET` | `/disputes/:id/attachments/:attachmentId` | Yes | Dispute and attachment IDs | Participant-scoped binary response. |
| `POST` | `/auth/zalo/miniapp` / `/auth/zalo/link` | No/flow-specific | Server-verified Zalo token or CodeMarket credentials | CodeMarket session. |

The frontend follows `Page -> service module -> ApiClient -> backend`, with one Blob-specific method (`requestBlob`) in the shared client. No direct page-level `fetch` or duplicated base URL was found in the audited Mini App source.

### Contract mismatches or risks

- F-008 is resolved: orders are bounded/paginated and refund/dispute `hasNext` is consumed by continuation UX.
- F-006/F-010 are resolved for buyer responses through explicit safe projections; seller/admin serializers remain role-specific legacy contracts.
- The frontend response mappers use `unknown`/record guards for marketplace data, which is defensive but can silently drop malformed fields; errors are raised for invalid primary product/seller records.
- The backend still has broad `any` in service/controller boundaries, especially webhook and serializer code; see Section 13.

## 12. Error / Feedback Audit

The shared error path is structurally good:

```text
ApiClient response
  -> ApiError / normalized backend payload
    -> getUserFacingErrorMessage()
      -> ErrorState for initial load
      -> inline field/message for validation
      -> shared ZaUI Snackbar for mutation
      -> auth/session flow for 401 expiry
```

Observed strengths:

- `src/services/api/errors.ts` preserves safe localized 4xx business messages and replaces technical/provider/internal details with safe fallback copy.
- 401 refresh/session expiration is centralized and does not create duplicate mutation errors.
- Initial-load failure is mostly rendered through `ErrorState`; product, seller, order and list pages provide retry.
- Coupon/refund/dispute form validation is inline; mutations use the shared Snackbar where appropriate.
- Attachment decode/request failures are generic and do not expose browser, R2 or API internals.
- There is one ZaUI `SnackbarProvider` in `AppShell`; `useAppSnackbar` adds dedupe windows and duration defaults.

Gaps:

- Category and detail retry gaps (F-004/F-005) are resolved with normalized copy and in-place retry actions.
- Some components still have dense one-line JSX, making it harder to see whether every error branch has a useful action.

Success feedback is used for mutations rather than data loading. Duplicate feedback is generally deduped by key, and no second toast library was found.

## 13. Code Quality Audit

### Separation and maintainability

- API access is centralized in `src/services/*`; no raw HTTP call was found in pages.
- Domain components are appropriately custom where ZaUI has no semantic equivalent: product cards, order/refund/dispute cards, status badges, secure viewer composition and feedback states.
- `checkout/index.tsx` is the primary mixed-responsibility component: it owns HTTP orchestration, payment state, coupon mutations, Clipboard action, navigation, modal state and presentation.
- `disputes/detail.tsx` and secure attachment hooks correctly isolate Blob lifecycle but still have complex request maps and viewer state that should be covered by focused tests.
- `products/index.tsx` has a split initial-load/pagination state machine; F-003 is the concrete symptom.
- `sellers/detail.tsx` has separate seller and product loads, which is understandable but a feature hook could simplify retry/state transitions.

### TypeScript quality

- Mini App source uses strict compiler options and now pins local TypeScript 5.7.2; `noImplicitAny` remains explicitly false and is a separate long-term typing decision.
- Frontend API boundaries favor `unknown` plus runtime mapping in marketplace services, which is safer than unchecked `any`.
- Backend uses many `any` assertions in Prisma serialization and provider/webhook paths, including `payments.controller.ts:86` and order/dispute serializers. This is technical debt at security/financial boundaries, but no new critical bypass beyond F-001 was inferred solely from the assertions.
- DTO types in the Mini App are manually maintained and should be contract-tested against backend serialization, especially payment/order/refund/dispute fields.

### Duplication and dead code

- Shared format/status/error/Snackbar/clipboard abstractions exist and are reused.
- Product image, avatar fallback, empty/error/loading and status badge patterns are shared.
- No app-owned SCSS legacy file was found. The old styling path exists only in metadata (F-012).
- No browser-native `window.confirm`, `window.alert`, duplicate clipboard implementation or second toast library was found.
- `jotai` is declared and present, but no current `from "jotai"` import was observed in the Mini App source; confirm whether it is template residue before removal. Do not remove it as part of a financial fix.
- No broad `console.log`, temporary debug probe, or commented-out old payment implementation was found in the Mini App source scan. Existing development-only attachment diagnostics should remain development-gated.

### Code quality scorecard

| Dimension | Rating | Evidence |
|---|---|---|
| Architecture | Good | Clear AppShell -> router -> pages -> services -> backend direction. |
| Separation of concerns | Good with notes | API/domain boundaries remain clear; focused hooks now own checkout, marketplace, post-purchase and cart/order async lifecycles (F-015 partially fixed). |
| API layer | Good | Central `ApiClient` owns auth, timeout, cancellation, error parsing and Blob requests. |
| State management | Good | Auth/cart have single owners; page-local server data is deliberate and pagination identity is guarded. |
| Types | Acceptable with debt | Local TypeScript is pinned and passing; backend provider/serializer boundaries still use `any`. |
| Duplication | Good | Shared feedback, status, formatting, clipboard and image abstractions are reused. |
| Dead code/config residue | Acceptable | No confirmed app dead path; `jotai` remains for compatibility pending separate usage removal review. |
| Error handling | Good | Normalized safe errors, category retry and detail retry are now present. |
| Testability | Needs work | No Mini App test script/files; critical browser/device journeys remain uncovered. |

## 14. ZaUI Adoption Audit

The installed package is `zmp-ui@1.11.14`; the audit compared source usage with its installed types/runtime and the available ZaUI documentation snapshot.

| Concern | Current implementation | ZaUI equivalent | Decision |
|---|---|---|---|
| App/page/router | `App`, `Page`, `ZMPRouter`, `AnimationRoutes` | Direct ZaUI primitives | Keep. |
| Header | `MobileHeader` composes ZaUI `Header` | `Header` | Keep domain wrapper; scoped CSS only. |
| Bottom navigation | `BottomNav` composes `BottomNavigation` and items | `BottomNavigation` | Keep; cart badge is domain-specific. |
| Buttons/icons | ZaUI `Button` and `Icon` | Same | Keep. |
| Inputs/search | `SearchBar` uses `Input.Search` | `Input.Search` | Correct. |
| Select/coupon/forms | ZaUI `Select`, `Input.TextArea` | Same | Correct. |
| Modal confirmation | Shared `ConfirmModal` uses `Modal` | `Modal` | Correct; no native confirm/alert. |
| Snackbar | Shared `SnackbarProvider`/hook | `SnackbarProvider` | Correct; no duplicate provider. |
| Product gallery | `Swiper`, `ImageViewer`, custom product frame | `Swiper`, `ImageViewer` | Correct; custom frame adds stable geometry. |
| Secure attachment viewer | Domain `SecureImageViewer` around ZaUI viewer | `ImageViewer` | Correct; Blob lifecycle/portal/scroll lock are domain responsibilities. |
| Profile navigation | ZaUI `List`/`List.Item` with domain action rows | `List` | Appropriate; native buttons remain for keyboard/action semantics. |
| Avatar | Domain fallback wrapper around ZaUI `Avatar` | `Avatar` | Appropriate. |
| Empty/error/loading | Custom domain states | No exact ZaUI semantic equivalent | Keep. |
| Product/order/refund/dispute cards | Custom compositions | No exact equivalent | Keep; do not blindly replace. |

No additional UI library was found. ZaUI adoption is **GOOD** for generic primitives. Remaining work is compatibility testing, not a wholesale component replacement.

## 15. Tailwind / CSS Audit

### Tailwind

- Tailwind is the default styling system; `tailwind.config.js` defines project colors, radius, shadows, safe page height, gallery/product aspect ratios and the `xs` breakpoint.
- `npm run check:styles` passed and found no app-owned `.scss`/`.sass` source.
- No CSS Modules, styled-components or ordinary large custom stylesheet was found in Mini App source.
- `globals.css` retains only Tailwind directives, root ZaUI variables, base normalization, scoped ZaUI typography/navigation overrides, safe-area helpers, scrollbar utility and reduced-motion rules.
- Arbitrary values are now concentrated in intentionally art-directed surfaces and unique geometry; repeated spacing/radius/typography values use project tokens (F-014).

### Global CSS and override safety

The ZaUI overrides are scoped below `.mini-app-shell` or `.mini-app-header`/`.mini-app-bottom-nav`; there is no unscoped override of every `.zaui-*` element. The only `!important` usage is in the reduced-motion media query, where it is intentional to suppress animation. The `.zaui-page` overflow override is explicitly documented as avoiding a nested page scroller, but it remains a version-sensitive integration point and should be checked after ZaUI upgrades.

### Styling configuration finding

`zmp-cli.json` no longer declares the obsolete SCSS preprocessor; no app-owned SCSS/Sass source is present.

## 16. UI Consistency Audit

### Consistent patterns observed

- Shared page background, mobile header, fixed bottom navigation and safe-area main padding.
- Repeated card vocabulary: surface background, line border, `rounded-mini-*`, and `shadow-mini-*`.
- Shared typography overrides for ZaUI buttons, inputs, body text, titles and nav labels.
- Shared Vietnamese status mapping through `src/utils/status.ts`; raw order/payment/refund/dispute enums are not intentionally shown.
- Shared `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingState`, `FallbackAvatar`, `ProductImage` and Snackbar abstractions.
- Primary/secondary/tertiary button hierarchy is generally clear; pending payment outranks back navigation in order detail.
- Meaningful ZaUI icons are used for navigation, cart, retry, attachment, copy, file and image actions; no random emoji or second icon library was found.

### Inconsistencies to address

- Some screens retain dense domain JSX, but lifecycle orchestration is now separated into focused hooks; remaining density is tracked as the residual F-015 item.
- Refund detail formats the amount with `truncate`; this is safe against overflow but may hide a long amount rather than wrapping or scaling. This is a low-risk polish observation, not a confirmed clipping defect at supported business amounts.
- Some purchase action sections use dense card nesting. This is readable at normal widths but should be included in manual viewport checks.

### UI consistency scorecard

| Dimension | Rating | Evidence |
|---|---|---|
| Typography | Good with notes | Shared ZaUI typography overrides and project font stack; a few local arbitrary sizes remain (F-014). |
| Spacing/cards | Good with notes | Shared surface, border, radius and shadow vocabulary; some one-off values drift. |
| Buttons/forms | Good | ZaUI controls, clear primary/secondary hierarchy and inline form validation are used. |
| Status badges | Good | Centralized Vietnamese status/variant mapping is reused across post-purchase flows. |
| Icons/navigation | Good | ZaUI icons and shared header/bottom navigation; no competing icon library found. |
| Loading/empty/error | Good | Shared states cover major pages and refund/dispute detail retry is available. |
| Responsive | Good with manual gates | Static 320-430px review is positive; no interactive viewport/device run was available. |
| Safe area | Good with manual gates | Explicit safe-area helpers and overlay scroll lock exist; iOS verification is pending. |
| ZaUI adoption | Good | Generic primitives use installed ZaUI; domain cards/viewers remain custom where appropriate. |
| Tailwind consistency | Good | Tailwind-first, no source Sass, and repeated values use project tokens; unique art direction remains local. |

The correct goal is consistent primitives and hierarchy, not pixel-identical layouts across marketplace, payment and post-purchase contexts.

## 17. Responsive / Safe Area Audit

### Required viewport static review

| Viewport | Static result | Runtime result |
|---|---|---|
| 320 x 568 | Utilities include `min-w-0`, wrapping, truncate/line-clamp and mobile-first single-column grids | NOT TESTED |
| 360 x 640 | `xs` breakpoint begins at 360px; category scroller and card wrapping are defined | NOT TESTED |
| 375 x 667 | Product/order/refund/dispute cards use flexible bases and shrink-safe controls | NOT TESTED |
| 390 x 844 | Page width constrained by `sm:max-w-mini`; fixed bottom navigation is padded by safe-area main | NOT TESTED |
| 393 x 852 | Same as 390px; attachment grids switch only at `xs` | NOT TESTED |
| 414 x 896 | Wider cards and two-column attachment layouts are expected | NOT TESTED |
| 430 x 932 | Same responsive rules; no fixed page width observed | NOT TESTED |

### Horizontal scroll

- Category chips intentionally use `overflow-x-auto`, `shrink-0`/nowrap-style item behavior and hidden scrollbar (`category-chips.tsx`).
- Product detail thumbnail strip is an intentional horizontal scroller.
- No global `overflow-x-hidden` band-aid was found on the app shell.
- Page-level widths use `w-full`, `min-w-0`, flex shrink/basis and wrapping in major cards.
- Long Vietnamese copy, seller names, attachment filenames and IDs use `break-words`, `overflow-wrap:anywhere`, `truncate` or line clamp in the audited components.

### Vertical scroll and safe area

- `globals.css` documents that `AnimationRoutes` owns the page scroll surface and sets ZaUI page overflow visible to avoid nested scrolling.
- Bottom navigation is fixed; `.safe-area-main` adds bottom padding including `env(safe-area-inset-bottom)` and additional nav space.
- Checkout intentionally hides bottom navigation to keep the focused payment CTA clear.
- Secure ImageViewer uses the overlay scroll-lock hook and restores body/scroll-owner state on close/unmount.
- No evidence of a second global safe-area padding layer was confirmed, but iOS simulator/device verification is still required.

Static responsive posture is **GOOD WITH MANUAL GATES**. The report does not claim that all seven viewport sizes were interactively tested.

## 18. Security Audit

### Critical boundaries

- Payment: F-001 is remediated by production controller/service guards. PayOS create/reconcile/webhook paths keep secrets/provider verification on the backend and compare order code/amount/provider identifiers.
- Download: entitlement query requires authenticated user, paid order, matching product and no completed refund (`downloads.service.ts:164-183`). No storage key or permanent private URL is returned to the Mini App.
- Dispute: `assertCanView` checks buyer, approved seller association or admin before returning detail/comments; attachment retrieval is participant scoped. No IDOR was confirmed.
- DevAuth: frontend and backend environment gates are both present; endpoint accepts configured server-side test email rather than client-selected identity.
- Errors: normalized frontend copy filters raw status/provider/internal details; no raw Prisma/SQL/R2/stack/CSP payload is intentionally rendered.

### Security debt

- F-009: broad CSP remains pending evidence-based runtime tightening.
- F-006/F-010: historical broad DTO issue is fixed for buyer responses; role-specific seller/admin contracts remain intentionally broader.
- Backend `any` at webhook/serialization boundaries should be reduced, but no direct exploit was inferred without a concrete unsafe path.
- Production CORS, proxy headers, cookie/security deployment settings and real ZMP origins remain environment-dependent and were not asserted from the Mini App repo alone.

### Security scorecard

| Dimension | Rating | Evidence |
|---|---|---|
| Authentication | Good with manual gates | Server-verified Zalo token, bearer refresh flow and protected routes; real Zalo execution not tested. |
| Authorization | Good | Backend ownership/role/participant checks cover orders, refunds, disputes, attachments and downloads. |
| Payment | Good with manual gate | PayOS webhook/reconcile invariants and production mock guard are covered; real provider verification remains. |
| Private files | Good | Entitlement precedes binary stream, telemetry follows preparation and public DTOs omit storage keys. |
| Dispute attachments | Good | Participant-scoped endpoint, Blob/object URL lifecycle and viewer cleanup are present. |
| Data minimization | Good with notes | Buyer dispute/order DTOs are explicit and minimal; seller/admin legacy contracts remain role-specific. |
| DevAuth isolation | Good | Frontend and backend environment gates prevent arbitrary production DevAuth. |
| Error leakage | Good | Technical/provider/internal errors are normalized to safe user-facing copy. |
| External URLs/CSP | Needs hardening | PayOS host is constrained for explicit opens; CSP remains broader than least privilege (F-009). |
| Secrets | Good | No client PayOS/R2/JWT/SMTP/database secrets found in audited bundle/config paths. |

### Data flow: private dispute attachment

```text
private R2/storage
  -> authenticated backend attachment endpoint
    -> dispute participant authorization
      -> binary response
        -> ApiClient.requestBlob()
          -> Blob/object URL
            -> SecureImageViewer / ZaUI ImageViewer
              -> revoke on close/unmount
```

Supported image types are restricted to JPEG/PNG/WEBP; PDFs use a separate secure document download/open path. Object URL cleanup, abort controllers, viewer portal geometry and background scroll lock are present. No public-R2 workaround or permanent signed URL is used by the Mini App.

## 19. Performance Audit

### Bundle and rendering

- Production build passes with safe production env and reports approximately 619 kB JavaScript chunk size, above Vite's 500 kB warning threshold.
- No evidence of an eager fetch of all private attachments; image blobs load after explicit selection and only valid images are passed to the viewer.
- Product list requests are paginated at 12; seller product requests are also paginated.
- Orders, refunds and disputes are now bounded/paginated with Mini App continuation; backend/admin legacy list paths remain separately scoped.
- Product cards use stable dimensions/image wrappers and fallback image behavior; attachments use Blob lifecycle cleanup.

### Request and render behavior

- API client has a 15-second timeout and caller cancellation.
- Search/debounced initial loading and pagination both use cancellation/request identity (F-003 resolved).
- Cart badge subscribes to an external store rather than refetching per render.
- Payment status polling/reconcile is scoped to checkout/payment state; no N+1 request per order card was found in the Mini App.
- Seller public profile and products are separate requests, which is reasonable for independent loading/retry but can be combined only with evidence of a user-visible latency issue.

Performance score: **Acceptable with bounded-list and bundle follow-up**. Avoid premature memoization or a new query library before fixing correctness and measuring real-device behavior.

### Performance scorecard

| Dimension | Rating | Evidence |
|---|---|---|
| Bundle | Acceptable with follow-up | Production JS chunk is approximately 619 kB and exceeds Vite's 500 kB warning threshold. |
| Requests | Good | Shared API client, cancellation for initial/search loads and no page-level raw fetch/N+1 pattern found. |
| Rendering | Acceptable | Stable product/image geometry; page composition is smaller while focused hooks isolate change complexity (F-015 partially fixed). |
| Images/attachments | Good with manual gates | Lazy explicit attachment Blob loading and cleanup; device behavior unverified. |
| Pagination | Good with notes | Product/order/refund/dispute lists are bounded and continuation-aware; further cursor optimization is not required by current scale evidence. |
| Caching/invalidation | Acceptable | Shared cart cache is reactive; product/order/refund/dispute data is page-local and refetched on mount. |
| Polling | Good with provider gate | Payment polling/reconcile is scoped to checkout state; PayOS reachability not tested. |

## 20. Test Coverage Audit

### Existing coverage inventory

The Mini App package now has a focused `test:unit` script covering pure payment-status and formatter rules; browser/device e2e coverage remains unavailable. Backend integration coverage includes focused suites for:

- Zalo auth and DevAuth production isolation.
- Coupon lifecycle.
- Refund cancellation.
- Dispute attachment creation/access.
- R2 cleanup/orphan safety.
- Product moderation and seller approval.
- Maintenance behavior.
- Notification/worker and seller transaction paths.

### Critical coverage gaps

| Area | Existing evidence | Gap |
|---|---|---|
| Auth | Backend Zalo auth integration and source gates | Real Zalo SDK/device login, expiry and permission denial. |
| Cart | Source-level shared store and prior verification | Automated Mini App mutation/reactivity test. |
| Checkout | Backend integration architecture and build | Browser double-submit, stale cart, coupon edge cases. |
| Payment | Backend reconciliation code and focused source review | Real PayOS, webhook reachability, duplicate tabs, provider terminal states. |
| Payment resume | Durable route/state implementation | Reload/restart/manual device verification. |
| Secure download | Backend entitlement source and integration coverage for related private files | Stream failure telemetry semantics and real Zalo Blob download. |
| Refund | Backend refund integration suites | Mini App form/detail retry and long-list behavior. |
| Dispute | Attachment create/access integration suites | Mini App viewer geometry/scroll lock and response-shape assertions. |
| Responsive/accessibility | Static CSS review | Seven viewport sizes, screen-reader/keyboard basics, touch targets. |

## Manual QA Matrix

Results are deliberately left as `NOT RUN`; no real device or Browser Simulator execution was available in this audit.

| Journey | Browser Simulator | Real Zalo Device | Result | Notes |
|---|---|---|---|---|
| Auth/login/expiry/logout | NOT RUN | NOT RUN | NOT TESTED | Verify Zalo token, refresh and session-expiry prompt. |
| Browse/search/filter | NOT RUN | NOT RUN | NOT TESTED | Include rapid query + load-more race. |
| Category horizontal scroll | NOT RUN | NOT RUN | NOT TESTED | Test 320-430 widths and touch scrolling. |
| Product gallery/ImageViewer | NOT RUN | NOT RUN | NOT TESTED | Test failed image, multiple images, fullscreen geometry. |
| Cart add/remove/clear/badge | NOT RUN | NOT RUN | NOT TESTED | Confirm badge updates without tab switch. |
| Checkout/coupon | NOT RUN | NOT RUN | NOT TESTED | Verify inline error, loading and duplicate submit. |
| PayOS QR/copy/open/status | NOT RUN | NOT RUN | NOT TESTED | Use sandbox/test provider only; verify explicit external action. |
| Payment resume after reload/restart | NOT RUN | NOT RUN | NOT TESTED | Confirm same active payment is reused. |
| Order detail/download | NOT RUN | NOT RUN | NOT TESTED | Verify entitlement and Blob/file behavior. |
| Review | NOT RUN | NOT RUN | NOT TESTED | Verify eligibility and feedback. |
| Refund create/list/detail | NOT RUN | NOT RUN | NOT TESTED | Include transient detail failure and retry. |
| Dispute/create/list/detail | NOT RUN | NOT RUN | NOT TESTED | Include participant and invalid attachment cases. |
| Private attachment viewer | NOT RUN | NOT RUN | NOT TESTED | JPEG/PNG/WEBP/PDF, revoke, scroll lock, iOS. |
| Safe area/bottom nav | NOT RUN | NOT RUN | NOT TESTED | Check final CTA and bottom inset on iPhone. |
| External URL/CSP | NOT RUN | NOT RUN | NOT TESTED | Verify PayOS host restriction and remote media. |

## 21. Known Good Architecture - Do Not Rewrite

Preserve these unless a concrete regression or requirement requires change:

- Centralized `ApiClient` with bearer auth, timeout, cancellation, single-flight refresh and normalized Blob requests.
- Server-side Zalo token verification and backend ownership/role/seller-approval checks.
- Native ZMP token storage with logout cleanup and development-only browser storage fallback.
- Shared cart external store and BottomNav subscription/badge.
- Server-authoritative checkout pricing, coupon reservations and order snapshots.
- Checkout idempotency key, payment intent claim/locking and PayOS webhook/reconcile authority.
- Durable pending-payment resume through `/checkout?orderId=...`; opening order detail does not create a payment.
- Backend amount/order-code/provider verification before PayOS finalization.
- Late payment handling after cancellation through refund/reconciliation paths.
- Private download entitlement check before binary stream; no public source URLs/storage keys in Mini App DTOs.
- Private dispute attachment participant check -> binary Blob -> local object URL -> secure viewer flow.
- Object URL cleanup, abort handling and background scroll lock for attachments.
- ZaUI primitives for generic UI and custom domain compositions where no suitable primitive exists.
- Tailwind-first styling with scoped global CSS exceptions and safe-area helpers.
- Shared Vietnamese status labels, error normalization, Snackbar dedupe, modal confirmation, empty/error/loading states.
- Backend integration tests guarded by `_test` database naming; do not bypass the guard.

## 22. Technical Debt

Prioritized debt inventory:

| Debt | Evidence | Priority / status |
|---|---|---|
| Mock payment not environment-gated | F-001 | Immediate - FIXED |
| Missing local TypeScript compiler | F-002 | Immediate - FIXED |
| Product pagination race | F-003 | High - FIXED |
| Silent categories failure | F-004 | Medium - FIXED |
| Detail retry inconsistency | F-005 | Medium - FIXED |
| Broad dispute/order DTOs | F-006/F-010 | Medium - FIXED for buyer DTOs |
| Download metric event boundary | F-007 | Medium - FIXED as started telemetry |
| Unbounded/incomplete list pagination | F-008 | Medium - FIXED |
| Broad CSP | F-009 | Security hardening - PENDING MANUAL QA |
| Floating ZMP dependencies | F-011 | Low/release hygiene - FIXED |
| Stale SCSS CLI metadata | F-012 | Low - FIXED |
| Negative-zero formatter | F-013 | Low - FIXED |
| Arbitrary visual values | F-014 | Low - FIXED WITH NOTES |
| Large route components | F-015 | Low/architecture - PARTIALLY FIXED |
| No Mini App automated lint/e2e script | Section 20 and package scripts | Medium/release quality - unit test script exists; lint/e2e remain N/A |
| `any` at backend boundaries | Payment/order/dispute serializers and webhook | Medium/long-term |

## 23. Quick Wins

Low-risk fixes completed in this hardening pass:

- Normalize negative zero in `src/utils/format.ts` with a focused Vitest regression test.
- Add stable retry actions and request identity to refund/dispute detail pages.
- Replace silent category failure with a compact retryable state.
- Add local TypeScript and a unit test proving production mock-payment isolation.
- Remove stale `cssPreProcessor` metadata and pin runtime-critical ZMP dependencies.
- Add focused buyer DTO response tests before narrowing serializers.

Remaining low-risk cleanup: confirm whether `jotai` is still required before removing it; no removal is inferred from static imports alone.

## 24. Prioritized Findings

### Top 10 by impact

1. **F-001 / CRITICAL:** Production-accessible mock payment can grant paid state and entitlements.
2. **F-002 / HIGH:** Typecheck is false-green because TypeScript is not pinned/installed locally.
3. **F-003 / MEDIUM:** Product load-more response can belong to an older query.
4. **F-006 / MEDIUM:** Dispute response can expose PII/internal relations through object spread.
5. **F-008 / MEDIUM:** Orders are unbounded and refund/dispute continuation is ignored.
6. **F-009 / MEDIUM:** CSP uses broad sources and unsafe execution allowances.
7. **F-007 / MEDIUM:** Download telemetry is recorded before stream preparation succeeds.
8. **F-010 / MEDIUM:** Buyer order DTO includes unnecessary internal fields.
9. **F-005 / MEDIUM:** Refund/dispute detail errors have no retry action.
10. **F-004 / MEDIUM:** Category failures disappear without user feedback.

### Release ordering

| Priority | Findings | Required decision |
|---|---|---|
| P0 | F-001 | Completed: production mock payment is denied and unit-tested. |
| P1 | F-002, F-003 | Completed: local type verification and pagination request identity. |
| P2 | F-006, F-007, F-008, F-010 | Completed: buyer DTOs, stream-start telemetry and bounded continuation. |
| P2-remaining | F-009 | Pending manual runtime origin inventory before CSP narrowing. |
| P3 | F-004, F-005 | Completed: category/detail recovery UX. |
| P3 | F-015 | Partially fixed: focused hooks extracted; residual JSX density remains deliberately explicit. |
| P4 | F-011-F-014 | Completed, with F-014 retaining intentional one-off art direction. |

Post-hardening phase state: **Phase A PASS**, **Phase B PASS**, **Phase C PASS WITH F-009 MANUAL QA**, **Phase D PARTIALLY FIXED**, **Phase E PASS**.

## 25. Recommended Fix Phases

### Phase A - Production Blockers (COMPLETED)

Scope:

- Gate/remove `POST /payments/mock` outside development/test.
- Add an integration test proving production configuration cannot invoke it.
- Add local TypeScript and make typecheck fail on missing local toolchain.

Files/domains:

- Backend payments/auth module configuration.
- Mini App `package.json` and lockfile.

Dependencies:

- Environment policy, guarded test database, dependency compatibility.

Estimated complexity:

- Small.

### Phase B - Business Flow Reliability (COMPLETED)

Scope:

- Add query identity/cancellation to product pagination.
- Add category error/retry state.
- Add refund/dispute detail retry.
- Define order/refund/dispute pagination contract and consume `hasNext`.
- Define download metric event semantics and prevent failed-stream counts.

Files/domains:

- `pages/products/index.tsx`, marketplace list hook/API.
- Refund/dispute pages and post-purchase API.
- Backend orders/downloads and list DTOs.

Dependencies:

- API contract and manual rapid-navigation/list tests.

Estimated complexity:

- Medium.

### Phase C - Security and Contract Hardening (COMPLETED WITH F-009 PENDING MANUAL QA)

Scope:

- Replace broad dispute/order object spreading with role-specific DTOs.
- Audit all buyer-visible payment/order/refund/dispute fields.
- Narrow CSP after Simulator/device source inventory.
- Reduce `any` at payment webhook and serializer boundaries.

Files/domains:

- Backend disputes/orders/payments serialization.
- `index.html` CSP and release configuration.

Dependencies:

- Consumer inventory, real runtime network inspection, contract tests.

Estimated complexity:

- Medium to large.

### Phase D - Architecture / Clean Code (ACCEPTED INCREMENTAL DEBT)

Scope:

- Extract checkout payment/coupon state sections without changing server authority.
- Extract seller/product list hooks and post-purchase presentation sections.
- Add Mini App unit/component test harness for critical state machines.

Files/domains:

- `pages/checkout/index.tsx`, seller/product detail pages, post-purchase hooks/components.

Dependencies:

- Baseline behavior tests and stable API types.

Estimated complexity:

- Medium.

### Phase E - UI Consistency / Performance / Polish (COMPLETED)

Scope:

- Standardize repeated Tailwind values and stale CLI metadata.
- Pin reviewed ZMP/ZaUI dependencies.
- Investigate bundle split only after measurement.
- Execute all viewport, accessibility, safe-area, viewer and clipboard QA.

Files/domains:

- Tailwind config/components, `zmp-cli.json`, package manifest, release QA.

Dependencies:

- Design review, ZaUI compatibility review, Simulator and device access.

Estimated complexity:

- Small to medium.

## 26. Production Readiness

Assessment: **READY FOR MANUAL DEVICE QA**.

Source-level CRITICAL/HIGH findings unresolved: **0**. All resolvable MEDIUM findings are fixed or explicitly bounded; F-009 is pending manual runtime origin inventory rather than being tightened by guesswork. F-015 is partially fixed with residual low-risk presentation density documented below.

Required before production/Zalo review:

- Run Browser Simulator and real Zalo Android/iOS matrix for auth, payment resume, attachments, clipboard, safe area, external webview and viewer scroll lock.
- Verify production API/CORS/PayOS webhook/network configuration and execute provider sandbox/manual payment recovery checks.
- Run guarded backend integration suites with `TEST_DATABASE_URL` ending in `_test`.
- Inventory actual runtime CSP origins and narrow directives only with evidence.
- Confirm rollback bundle and release monitoring plan before upload/deploy.

This report does not claim production-ready status or real-money/device verification.

## 27. Verification

### Commands run or recorded

- `git status --short`, branch and HEAD inspection: clean pre-report on `feat/zalo-miniapp` at `19f1b82`.
- `npm ls --depth=0 --json` in `codemarket-zalo-miniapp`: recorded installed versions above.
- `npm run check:styles`: passed.
- `npm run build`: default local-origin guard failed as intended; production-safe env build passed.
- `npm run typecheck`: passed with repository-local `typescript@5.7.2` and `node_modules/.bin/tsc`.
- `npm run test:unit`: passed (Mini App Vitest formatter regression; backend Jest mock-payment and buyer-DTO boundary tests: 5 tests).
- `npm run lint`: N/A; no script exists.
- Backend `npm run build`: passed.
- Backend `npx prisma validate`: passed.
- Integration tests: not run because `TEST_DATABASE_URL` was absent; no fallback database was used.
- `git diff --check`: passed after hardening changes; direct report whitespace scan found zero trailing-whitespace lines.

### Acceptance checklist

| Requirement | Result |
|---|---|
| Current source read and treated as authoritative | PASS |
| Context not used instead of source | PASS |
| Route map verified | PASS |
| Major buyer journeys audited | PASS |
| Pending payment resume audited | PASS |
| Payment duplication and financial invariants audited | PASS WITH F-001 FIXED |
| Cart state/reactivity audited | PASS |
| Coupon UX/business audited | PASS WITH NOTES |
| Orders/refunds/disputes/downloads audited | PASS WITH FINDINGS RESOLVED |
| Private attachment auth/viewer/scroll lock audited | PASS WITH DEVICE GATE |
| Auth/DevAuth/API/error/state/cache/async audited | PASS WITH FINDINGS RESOLVED |
| ZaUI/Tailwind/CSS/responsive/safe area audited | PASS WITH DEVICE GATE |
| Security/data minimization/payment/download audited | PASS WITH F-001/F-006/F-010 FIXED; F-009 PENDING MANUAL QA |
| Performance/pagination/N+1 audited | PASS WITH F-003/F-008 FIXED |
| Tests inventoried | PASS |
| Build verification run where available | PASS |
| `git diff --check` run | PASS |
| No production deploy or production data changed | PASS |
| No production deploy | PASS |

### Final repository check

After saving this report, run:

```text
git status --short
git diff --check
```

Expected result: the report is the only new/modified audit artifact, and `git diff --check` reports no whitespace errors.

## Final Summary Table (Pre-hardening Baseline)

| Severity | Count |
|---|---:|
| CRITICAL | 1 |
| HIGH | 1 |
| MEDIUM | 8 |
| LOW | 5 |
| INFO | 2 |
| Total findings | 17 |

Top 10 findings are listed in Section 24 in descending impact order. The table preserves the pre-hardening severity inventory; current finding disposition and evidence are recorded on each finding.

# Mini App Production Hardening Result (Baseline Before Clean-Code Refactor)

Status: **Completed — READY FOR MANUAL DEVICE QA**

## Findings

| Severity | Before | After |
|---|---:|---:|
| CRITICAL | 1 | 0 unresolved |
| HIGH | 1 | 0 unresolved |
| MEDIUM | 8 | 0 unresolved; F-009 pending manual QA |
| LOW | 5 | 0 open; F-015 accepted |
| INFO | 2 | 0 open; F-017 pending manual QA |

## Fixed Findings

F-001 through F-008, F-010 through F-014 are fixed or fixed with notes. Changes include production mock-payment guards and tests, local TypeScript, request identity/cancellation, retryable category/detail states, bounded continuation, stream-start telemetry ordering, buyer-safe DTOs, pinned ZMP packages, removal of stale SCSS metadata, negative-zero normalization and Tailwind tokenization.

## Remaining Findings

- F-009: CSP narrowing is **PENDING MANUAL QA** until actual ZaUI/ZMP/Zalo/remote-image/API/PayOS origins are captured.
- F-015: accepted low-risk maintainability debt; incremental extraction may follow behavior baselines.
- F-017: real Simulator/device/provider execution remains pending.
- Backend `any` boundary cleanup and `jotai` usage confirmation remain non-blocking follow-up debt.
- `npm audit --omit=dev` reports 5 moderate transitive advisories through the pinned ZMP/ZaUI stack (Sentry/react-router); no compatible non-breaking remediation was applied and vendor compatibility review remains required.

## Financial Verification

- Frontend still cannot set `PAID` or finalize an order.
- PayOS webhook/reconcile remains authoritative and idempotent.
- Existing active payment is reused; resume does not rebuild from cart or reapply coupons.
- Production `/payments/mock` is denied at controller and service boundaries and covered by a unit test.

## Security Verification

- Buyer ownership, seller/admin roles, download entitlement and dispute attachment participant checks remain backend-enforced.
- Buyer order/dispute DTOs no longer expose raw user/author relations, seller user IDs or unnecessary internal fields.
- No storage keys or provider secrets are returned to the Mini App; internal errors are normalized.

## Business Flow Regression

Source-level re-audit covers Auth, Browse, Search/Filter, Product Detail, Seller Storefront, Cart, Checkout, Coupon, Payment, Payment Resume, Orders, Secure Download, Reviews, Refund, Dispute, Private Attachments and Account. Each has a start/continue/recover/complete path or an explicit error/retry state; no new dead-end was found.

## Build / Typecheck

- Mini App `npm run test:unit`: PASS (1 test).
- Mini App `npm run typecheck` with local TypeScript 5.7.2: PASS.
- Mini App `npm run check:styles`: PASS.
- Mini App production-safe `npm run build`: PASS; approximately 619 kB JS chunk warning remains.
- Backend unit tests: PASS (5 tests).
- Backend `npm run build`: PASS.
- Backend `npx prisma validate`: PASS (Prisma 7 config deprecation warning only).
- Guarded integration tests: not run; `TEST_DATABASE_URL` was unavailable and no development DB fallback was attempted.
- `git diff --check`: PASS.

## Device QA Still Required

Browser Simulator and real Zalo Android/iOS checks for Zalo auth/expiry, PayOS sandbox/webhook/restart, clipboard permissions, Blob/PDF handling, ImageViewer geometry and scroll lock, safe-area/bottom-nav overlap, responsive widths 320–430px, external webview and CSP origin inventory.

## Files Modified

- Backend: payment guards/tests, buyer DTO serializers/tests, bounded order query, download telemetry ordering.
- Mini App: pagination/retry flows, local TypeScript/Vitest, Tailwind tokens, formatter, pinned dependencies, ZMP metadata.
- Web frontend: order-page response adapter/types for the bounded backend contract.
- Documentation: this audit and the final architecture handoff update.

## Final Production Readiness

**READY FOR MANUAL DEVICE QA** — not production-approved until the listed real-device/provider/CSP gates are completed.

# Mini App Clean Architecture Refactor Result

Status: **Completed**

## Scope Audited

Current source, `PROJECT_CONTEXT_HANDOFF.md`, `MINIAPP_CONTEXT_HANDOFF.md` and
the full audit were re-read before changes. The refactor covered Checkout,
Payment presentation, Product Detail, Seller Storefront, Dispute Detail, Cart,
Order Detail, Refund List and Refund Detail, plus the related hooks and pure
status utility. The existing API client, auth provider, cart store, payment
resume flow, private attachment flow, ZaUI primitives and Tailwind boundary
were treated as known-good architecture.

## F-015

Previous status: **ACCEPTED TECHNICAL DEBT**

Final status: **PARTIALLY FIXED**

Reason: mixed page responsibilities were separated where the boundary was
clear and regression-sensitive. Lifecycle/business logic now lives in focused
domain hooks, while pages retain route orchestration and presentation. Some
domain JSX remains explicit by design; no generic abstraction was introduced
just to reduce line count.

## Architecture Before

Several route modules combined API lifecycle, business state, payment/coupon
actions, request coordination, navigation and large JSX branches. Checkout was
853 LOC with four effects and payment/coupon/polling orchestration in the page.
Product Detail (345 LOC), Seller Storefront (408 LOC), Dispute Detail (182 LOC),
Order Detail (247 LOC), Cart (264 LOC) and the refund pages also mixed data
loading with presentation and mutation state.

## Architecture After

```text
Route page
  -> route params + navigation + explicit UI composition
  -> focused domain hook
       -> async lifecycle / request identity / business mutation state
       -> existing service/API boundary
  -> domain components and ZaUI primitives
```

Payment and private attachment invariants remain backend/service-authoritative;
the refactor only moved frontend ownership boundaries.

## Refactored Targets

### Checkout

Before LOC: 853 (`pages/checkout/index.tsx`).

After LOC: 566 page LOC plus 475 hook LOC and 46 pure status utility LOC.

Responsibilities extracted: cart/order loading, payment status polling and
resume refresh, PayOS creation/reconciliation/cancellation, coupon mutations,
clipboard feedback and derived payment presentation state.

Files: `pages/checkout/index.tsx`, `pages/checkout/use-checkout.ts`,
`pages/checkout/status.ts`.

Tests: pure payment status rules covered by `status.test.ts`; existing backend
payment boundary tests remain green.

### Payment

Payment UI stays in the Checkout route, but its lifecycle is owned by
`useCheckout`. Webhook/reconcile authority, active-payment reuse, retry gating,
amount authority and idempotency semantics were not changed.

### Product Detail

Before LOC: 345. After LOC: 279 page LOC plus 217 hook LOC.

Responsibilities extracted: product loading/retry, authenticated add-to-cart
recovery, gallery/image failure tracking, viewer selection and image lifecycle.

Files: `pages/products/detail.tsx`, `pages/products/use-product-detail.ts`.

### Seller Storefront

Before LOC: 408. After LOC: 241 page LOC plus 213 hook LOC.

Responsibilities extracted: seller loading/not-found handling, product query
debounce, cancellation/request identity, retry and continuation pagination.

Files: `pages/sellers/detail.tsx`, `pages/sellers/use-seller-storefront.ts`.

### Dispute Detail

Before LOC: 182. After LOC: 132 page LOC plus 53 hook LOC.

Responsibilities extracted: dispute fetch lifecycle and attachment projection.
Existing `useSecureAttachmentPreview`, document download and ImageViewer
boundaries were retained unchanged.

Files: `pages/disputes/detail.tsx`, `pages/disputes/use-dispute-detail.ts`.

### Orders / Refund

Order Detail moved loading, stale-request protection, payment derivation and
resume state to `useOrderDetail` (247 → 206 page LOC plus 89 hook LOC).
Cart moved cart loading/mutations/confirmation state to `useCart` (264 → 187
page LOC plus 111 hook LOC). Refund List and Refund Detail now use focused
`useRefundList` and `useRefundDetail` hooks; list pagination and retry semantics
are unchanged.

## Shared Logic

Consolidated: pure payment status label/variant rules, domain-specific async
lifecycles, request-version guards and existing service/error/clipboard
abstractions.

Intentionally not consolidated: generic list/entity managers, ProductCard,
ZaUI wrappers, or a universal summary component. The remaining duplication is
small and semantically clearer than an opaque configuration layer.

## State Ownership

Auth: `MiniAppAuthProvider` remains the single owner.

Cart: `useCart` and Checkout read/write the existing shared cart store; badge
reactivity remains in `BottomNav`.

Checkout: `useCheckout` owns cart/order/payment/coupon lifecycle state; page
owns only composition and navigation affordances.

Payment: backend status and PayOS reconciliation remain authoritative;
`useCheckout` only coordinates presentation and user actions.

Dispute: `useDisputeDetail` owns dispute data; secure attachment hooks own Blob,
object URL, viewer and scroll-lock lifecycle.

## Effects / Async Cleanup

Moved route-level effects into focused hooks, retaining legitimate payment
polling, AppResumed refresh, debounce timers, request-version guards and
AbortController cleanup. Removed duplicated page-level loading/mutation
coordination and stale response writes from the refactored targets.

Remaining effects are valid synchronization with APIs, native app resume,
timers or object URL lifecycle; no render-time object URL creation or direct
page-level transport was introduced.

## Type Safety

`any` before: existing backend serializer/provider boundaries and legacy source
types, documented in the audit.

`any` after: no new `any` was introduced in the refactor; new hooks use existing
typed service contracts and explicit state return values.

Important boundaries improved: Checkout payment status, Product/Seller
marketplace responses, dispute detail, order detail and refund lifecycle now
have named hook boundaries; payment status mapping is independently testable.

Final clean-code search: direct `fetch` remains only in the shared API client;
`navigator.clipboard` remains only in the shared clipboard utility; payment
polling, API timeouts, debounce and attachment cleanup timers are legitimate;
debug `console` calls remain guarded by the attachment-image development flag;
no page-level `as any`, raw navigation confirmation, `overflow-x-hidden`, SCSS,
Sass or `!important` workaround was introduced.

## Dead Code

Removed: duplicated page-level API lifecycle implementations, obsolete imports,
duplicate status mapping in Checkout and redundant local mutation state.

Kept intentionally: payment polling/resume, secure attachment preview/document
hooks, shared cart store, centralized error normalization and ZaUI viewer.

## ZaUI

Custom primitives replaced: none; existing ZaUI usage was already appropriate.

Custom components retained: `PaymentQr`, `ProductImage`,
`DisputeConversation`, `SecureImageViewer`, `PurchaseActions` and feedback
components because they represent domain behavior without direct ZaUI
equivalents.

## Tailwind

Existing project tokens remain the styling vocabulary; no CSS module, SCSS or
Sass was added. Tailwind classes remain in page/components rather than being
moved to global CSS for line-count reasons.

## Business Regression

Auth: PASS source-level; device token/permission QA remains pending.

Cart: PASS — shared store, add/remove/clear, badge and self-purchase errors are
unchanged.

Checkout: PASS — cart validation, coupon, order creation, idempotency, loading,
errors and navigation remain in the same service flow.

Payment: PASS source-level — QR/copy/open/check/cancel/polling behavior retained.

Payment Resume: PASS source-level — same `orderId` and active-payment reuse.

Download: PASS — entitlement and private stream boundary untouched.

Refund: PASS source-level — create/list/detail/retry behavior retained.

Dispute: PASS source-level — conversation, private attachment authorization,
Blob/ImageViewer/PDF and scroll-lock architecture retained.

## Financial Invariants

Frontend never marks PAID: preserved; only backend webhook/reconcile finalizes.

Active payment reuse: preserved by `useCheckout` delegating to existing API
contracts and status semantics.

Idempotency: preserved for order creation and payment intent creation.

Coupon snapshot: preserved; resume never rebuilds from current cart or
re-applies coupons.

## Security Regression

Authorization: existing backend ownership/role checks remain the boundary.

Private downloads: entitlement check and private stream preparation unchanged.

Attachments: participant authorization → Blob → local object URL → ZaUI
ImageViewer remains unchanged.

DevAuth: production isolation remains unchanged.

Mock payment: production controller/service guards remain unchanged and tested.

## Test Results

Mini App unit: PASS — 3 tests (formatter regression plus two payment status
presentation tests).

Typecheck: PASS with local TypeScript 5.7.2.

Style: PASS; no app-owned SCSS/Sass files.

Build: PASS with safe production env; bundle remains approximately 623 kB and
the existing Vite chunk warning remains documented.

Backend tests: PASS — 5 focused Jest tests from the hardening baseline.

Backend build: PASS.

Prisma: PASS (`npx prisma validate`; deprecation warning only).

`git diff --check`: PASS.

## Bundle

Before: approximately 619 kB after the hardening baseline.

After: approximately 623 kB after the refactor.

Chunk warning: retained as performance debt; no blind lazy-loading or unrelated
bundle rewrite was introduced.

## Remaining Technical Debt

- F-009 CSP origin inventory remains **PENDING MANUAL QA**.
- F-015 is partially fixed; residual JSX density is intentionally explicit.
- Existing backend `any` boundaries remain a separate cleanup scope.
- Five moderate transitive `npm audit --omit=dev` advisories remain in the
  pinned ZMP/ZaUI dependency tree.
- Guarded integration tests still require `TEST_DATABASE_URL` ending in `_test`.

## Manual Device QA Still Required

- Zalo Android and iOS auth/expiry/permissions.
- PayOS sandbox/provider, webhook reachability, restart and resume.
- Blob/PDF/download, ImageViewer geometry and scroll lock.
- Clipboard fallback, safe-area/bottom navigation and 320–430px layouts.
- Production CORS/network configuration and CSP origin inventory.

## Files Added

- `src/pages/checkout/use-checkout.ts`
- `src/pages/checkout/status.ts`
- `src/pages/checkout/status.test.ts`
- `src/pages/products/use-product-detail.ts`
- `src/pages/sellers/use-seller-storefront.ts`
- `src/pages/disputes/use-dispute-detail.ts`
- `src/pages/cart/use-cart.ts`
- `src/pages/orders/use-order-detail.ts`
- `src/pages/refunds/use-refund-list.ts`
- `src/pages/refunds/use-refund-detail.ts`

## Files Modified

- `src/pages/checkout/index.tsx`
- `src/pages/products/detail.tsx`
- `src/pages/sellers/detail.tsx`
- `src/pages/disputes/detail.tsx`
- `src/pages/cart/index.tsx`
- `src/pages/orders/detail.tsx`
- `src/pages/refunds/index.tsx`
- `src/pages/refunds/detail.tsx`
- `MINIAPP_CONTEXT_HANDOFF.md`
- `MINIAPP_FULL_AUDIT.md`

## Final Assessment

**CLEAN CODE REFACTOR COMPLETE — READY FOR MANUAL DEVICE QA**

This result is not production approval. Manual/provider/CSP gates above remain
required, and no production deploy or real-money automated payment was run.

# Product Review UI/UX Audit Result (2026-09-02)

## Audit snapshot

- **Current structure:** Product detail receives reviews embedded in `GET /products/:slug` and displays at most three newest entries; no separate review fetch or pagination is used.
- **Available review data:** `id`, `rating`, `content`, `createdAt`, reviewer `fullName`/`username`/`avatarUrl`, product `averageRating`, and `reviewCount`.
- **Missing data:** verified-purchase state, seller response, rating distribution, pagination metadata, and a product-detail `updatedAt` field.
- **Component reuse plan:** keep the existing product loading/error boundary and reuse `FallbackAvatar`, `EmptyState`, `formatDate`, ZaUI primitives, and Tailwind tokens.

## 1. Files changed

- `src/components/marketplace/review-section.tsx` — new review summary and item presentation.
- `src/components/marketplace/index.ts` — exports the review section.
- `src/pages/products/detail.tsx` — composes the shared review section inside the existing card.
- `MINIAPP_FULL_AUDIT.md` and `MINIAPP_CONTEXT_HANDOFF.md` — review-flow audit and handoff notes.

## 2. Review API fields actually available

The Mini App product-detail response provides `averageRating`, `reviewCount`, and
an embedded newest-first `reviews` array. Each client-mapped review contains
`id`, `rating`, optional `content`, optional `createdAt`, and the public reviewer
fields `fullName`, `username`, and `avatarUrl`.

The dedicated backend `GET /products/:productId/reviews` currently returns the
Prisma review scalar payload plus a selected user relation, while the product
serializer returns `id`, `rating`, `content`, `status`, `createdAt`, and user
`id`/`fullName`/`username`/`avatarUrl`. The Mini App mapper deliberately projects
only the public fields listed above; it never renders user IDs, emails, status,
order-item IDs, product IDs, deleted timestamps, or raw backend objects.

There is no `updatedAt` in the product-detail review DTO consumed by the page,
no verified-purchase flag, seller response, rating distribution, or review
pagination metadata.

## 3. Previous UI

The card only showed the `Đánh giá gần đây` heading and up to three rows with a
single star icon, numeric rating, reviewer name, and optional content. It had no
avatar, date, average/count summary, or visual active/inactive star rating.

## 4. New UI hierarchy

The card now has a `Đánh giá` heading, an authoritative average-rating/count
summary, an optional `Đánh giá gần đây` label when the page is showing only a
subset, and up to three newest review items. Each item has a 40px avatar with a
fallback initial, reviewer name, five-star visualization, numeric rating, an
optional Vietnamese-formatted creation date, and readable wrapped content.
The list uses light dividers rather than nested cards or extra shadows.

## 5–6. Shared and ZaUI components reused

The implementation reuses `FallbackAvatar`, `EmptyState`, `formatDate`, Tailwind
tokens, and the existing card/layout classes. It uses ZaUI `Box`, `Text`, and
`Icon` primitives (the existing `zi-star-solid`/`zi-star` icons). No UI or icon
dependency and no SCSS were added.

## 7. Empty/loading/error handling

Zero reviews render the shared empty state with a product-specific message;
there is no blank review area. Reviews are embedded in product detail, so the
existing product-level `LoadingState` and `ErrorState` remain authoritative.
There is no separate review loading/error/retry state to add because the page
does not issue an independent review request; a product-load error still keeps
the existing retry flow intact.

## 8. Responsive handling

The summary and metadata use wrapping flex rows, `min-w-0`, shrink-safe avatar
and star groups, `break-words`, and `whitespace-pre-wrap`. Review content is
never truncated and long Vietnamese names/content cannot force horizontal
overflow. No global `overflow-x-hidden` workaround was introduced.

## 9. Backend changed

**No.** The existing contracts already provide enough data for this UI. The raw
dedicated review endpoint's broad scalar response is recorded above as a future
DTO-minimization finding, but changing that endpoint is outside this UI scope.

## 10. Unsupported fields deliberately not implemented

No verified-purchase badge, seller response, `updatedAt` display, rating
distribution, client-side aggregate calculation, “xem thêm” route, or fabricated
reviewer/date data was added.

## 11. Verification

- `npm run typecheck` — PASS.
- `npm run test:unit` — PASS (2 files, 3 tests).
- `npm run check:styles` — PASS; no app-owned SCSS/Sass files.
- `npx cross-env VITE_API_BASE_URL=https://api.codemarket.example npm run build` — PASS; 624.35 kB JS bundle and the existing >500 kB warning remain.
- `git diff --check` — PASS.
- Dependency review — no package or UI-library changes.

## 12. Remaining manual QA

Verify on Zalo Android/iOS at 320px, 390px, and 430px widths with 0/1/many
reviews; ratings 1/3/5; long reviewer names; long Vietnamese content; missing
and failed avatars; and valid/invalid creation dates. Confirm the product-level
retry state when the detail request fails. No device/browser visual run was
available in this environment.

# Vertical Scroll Ownership Audit (2026-09-02)

## Ownership findings

1. **Scrollbar one — `.zaui-routes-item` (AnimationRoutes):** ZaUI's
   `.zaui-routes .zaui-routes-item` sets `max-height: 100vh` and
   `overflow-y: auto`. This is the intended page-content scroll owner. The
   app now scopes its max-height to `100dvh - --mini-main-top-offset` so the
   owner fits below the main top offset while retaining the same owner.
2. **Scrollbar two — `body`/document viewport:** ZaUI's base stylesheet sets
   `body { height: 100%; overflow: auto; }`. The app shell and safe-area main
   establish viewport-sized content, so body also becomes scrollable while the
   route item is independently scrollable.

## Element-by-element audit

- `html`: ZaUI sets `height: 100%; overflow: hidden`; it is not the visible
  vertical owner. This vendor rule was not changed.
- `body`: the ZaUI `overflow: auto` rule was the second owner. App-owned
  `body { overflow: visible; }` now overrides it after the ZaUI import.
- `#app`: only width/min-height/min-width normalization; no overflow rule.
- `.zaui-app`: `App` is a context provider and does not render a scroll
  container in this composition.
- `.zaui-page`: ZaUI defaults to `overflow: auto`, but
  `.mini-app-shell .zaui-page { overflow: visible; height: auto; }` remains in
  place, so the page itself is not an additional owner.
- `AnimationRoutes`/`.zaui-routes`: the wrapper is `display: grid` with
  `overflow: hidden` for transition clipping; its `.zaui-routes-item` child
  owns vertical scroll with the app-scoped viewport max-height.
- `.mini-app-shell`: `min-h-screen` only; no overflow rule.
- `.safe-area-main`: viewport-aware min-height plus safe-area padding; no
  overflow rule. Its content flows into the route owner.
- `MobileHeader`: fixed/sticky header; no vertical scroll ownership.
- `BottomNav`: ZaUI fixed bottom navigation; no vertical scroll ownership.
- Home and all other route roots: `Page` uses `min-h-page`/normal flow only;
  no route root adds `overflow-y`.

## Search inventory and root cause

The source-wide search found only the intentional vertical owner above and
non-vertical clipping/horizontal scrollers: gallery/category `overflow-x-auto`,
image/card `overflow-hidden`, and text wrapping/truncation. No app-owned
`overflow-y-auto`, `overflow-scroll`, `h-screen`, `100vh`, or `100dvh` rule
creates a competing page scroller beyond the ZaUI route item and body baseline
described above.

The root cause was two independent `overflow:auto` declarations combined with
viewport sizing: ZaUI's body baseline was never reset when the app chose
AnimationRoutes as the page scroll surface. The app-owned `body {
overflow: visible; }` override removes that second owner. The route max-height
is also scoped to the available viewport below the main top offset so its
scrollport cannot extend underneath fixed chrome. These changes do not hide the
route scrollbar or add a global hidden overflow workaround. Overlay scroll-lock
still temporarily locks the body and discovered route owner only while a modal
or ImageViewer is open, then restores both values.

## Verification

- `npm run check:styles` — PASS; no app-owned SCSS/Sass files.
- `npm run typecheck` — PASS.
- `npx cross-env VITE_API_BASE_URL=https://api.codemarket.example npm run build` — PASS; existing >500 kB chunk warning only.
- `git diff --check` — PASS.

Manual confirmation remains required at 320x568, 360x640, 390x844, and
430x932 for long Home/Product Detail pages, Checkout, Order Detail, Dispute
Detail, modal/ImageViewer open-close, BottomNav navigation, and safe-area
insets. The connected browser surface was unavailable in this environment, so
these device/simulator checks were not executed here.

# Bottom Navigation Clearance Audit (2026-09-02)

## 1–5. Root cause and spacing strategy

The fixed ZaUI `BottomNavigation` is positioned at `bottom: 0` and has an
actual content height of `max(62px, calc(48px + env(safe-area-inset-bottom)))`:
ZaUI supplies the 48px baseline plus safe-area inset, and the app-owned
`.mini-app-bottom-nav .zaui-bottom-navigation-content` raises the minimum to
62px. The existing `.safe-area-main` used `padding-bottom: calc(72px +
env(...))`, but that padding lived outside the `.zaui-routes-item` scroll
surface. Its effective scrollable clearance was therefore zero, leaving the
last card/button behind the fixed nav.

The shared fix puts clearance directly on `.zaui-routes-item`, the existing
AnimationRoutes scroll owner, and scopes that owner to the viewport available
below the shared main top offset. The semantic `--mini-bottom-nav-height` token
mirrors ZaUI's actual `max(62px, 48px + safe-area)` behavior and adds a 16px
breathing gap. The main wrapper now has no outer bottom padding that could be
mistaken for scrollable clearance.

## 6–9. Files and route/safe-area handling

- `src/components/layout/app-shell.tsx` — adds shared
  `safe-area-main-with-bottom-nav`/`safe-area-main-without-bottom-nav` classes
  using the existing `isFocusedCheckout` route decision.
- `src/css/globals.css` — adds semantic top/nav/gap tokens, constrains the
  route scrollport to the available viewport, puts clearance on the actual
  `.zaui-routes-item` owner, and preserves the prior body/page scroll-owner
  rules.
- `src/components/feedback/confirm-modal.tsx` — reuses the shared overlay
  scroll-lock hook so ZaUI confirmation modals lock the actual route owner,
  which is no longer `.zaui-page`.
- `MINIAPP_FULL_AUDIT.md` and `MINIAPP_CONTEXT_HANDOFF.md` — records this
  audit and verification.

Checkout remains the only route without BottomNavigation and receives only
safe-area plus the normal 16px page gap. All other routes share the nav-height
clearance; no Home/Products/Orders-specific padding or fake spacer was added.

# Profile Role Badge Audit (2026-09-02)

## Source findings

`ProfileContent` reads the authenticated user from `useMiniAppAuth()`. The
authoritative field is `user.role.name`, typed as the lower-case union
`'user' | 'seller' | 'admin'`; the backend Prisma `RoleName` enum uses the same
values. The previous `ProfileStaticRow` rendered a non-action `List.Item` and
constructed `Tài khoản ${user.role.name}`, so an admin saw “Tài khoản admin” as
if it were navigable. It had no `onClick` or navigation; it was only a role
indicator and is safe to remove.

## UI update

The static account row was removed. The account section now contains only the
existing logout action. The profile identity header conditionally renders a
non-interactive `Quản trị viên` badge when `user?.role.name === "admin"`.
Normal users and sellers render no role placeholder or raw enum. The badge is
kept inside the identity flex container, uses the existing Tailwind design
tokens, and wraps independently at narrow widths while the name retains
priority through `min-w-0`, `flex-wrap`, and `break-words`.

No auth/session/API/backend logic changed; the badge is presentation only and
is not an authorization boundary. Logout, order/refund/dispute navigation, and
the existing protected-page gate are unchanged.

## Verification

The requested admin/normal-user, long name/email, avatar, and 320/360/390/430px
visual checks still require manual Chrome/Zalo Simulator execution in an
environment with those surfaces. Static checks passed:

- `npm run check:styles`
- `npm run typecheck`
- `npm run build` with `VITE_API_BASE_URL=https://api.codemarket.example`
- `git diff --check`

# Home-only BottomNavigation Follow-up (2026-09-02)

## Source comparison

The current source does not contain a Home-specific vertical-scroll or bottom-
clearance defect. Both Home and Products render the same root classes,
`Page className="min-h-page w-full min-w-0"`, under the same
`AppShell → AnimationRoutes → .zaui-routes-item` hierarchy. Neither page adds
`overflow-y`, a fixed/max height, a local vertical scroll owner, or a local
`padding-bottom` override. Home's `overflow-hidden` is limited to the hero
card, while `CategoryChips` owns only intentional horizontal overflow.

Home's latest section is a normal-flow `Box` containing the shared
`ProductGrid`; `ProductCard` uses an aspect-ratio image wrapper and ordinary
flow content, with no absolute positioning or fixed card height. The only
ending difference is that Products renders a trailing “seen all” `Text` after
its grid, whereas Home ends at the latest-products `Box`. That difference can
make Products appear to have more visual tail room, but it does not explain a
missing Home clearance while the shared page rule is active.

## Current scroll and clearance state

The only page-content owner remains `.zaui-routes-item` (`overflow-y: auto`),
with `body` and `.zaui-page` set to `overflow: visible`. For every non-checkout
route, including Home, the current computed scroll-owner bottom padding is
`calc(max(62px, 48px + env(safe-area-inset-bottom, 0px)) + 16px)` — 78px when
the bottom safe-area inset is zero. There is no Home-specific reduction to
report, so adding another page padding or spacer would duplicate the shared
clearance and violate the minimal-fix constraint.

## Verification gate

The connected Chrome/browser runtime reported no available browser instance,
so the requested DevTools `scrollHeight/clientHeight` inspection and visual
matrix could not be executed. Source inspection therefore cannot prove the
reported Home-only screenshot state. The shared fix now places clearance on
the actual `.zaui-routes-item` owner; no page-specific spacer was added. Re-run
the DevTools query on Home at the reported state if a visual discrepancy
remains; the expected sole owner is `.zaui-routes-item`.

Required static checks remain green: `npm run check:styles`, `npm run typecheck`,
`npm run build` (with the required HTTPS `VITE_API_BASE_URL`), and
`git diff --check`.

## 10. Nested-scroll regression check

No new overflow or scroll container was introduced. `.zaui-routes-item` stays
the one page-content owner and carries the clearance padding, while
`.zaui-page` and the body remain `overflow: visible`. Modal/ImageViewer
scroll lock continues to
temporarily lock the body and discovered route owner and restore both values.

## 11–13. Verification and remaining QA

Source-level verification covers the shared layout used by Home, Products,
Product Detail, Orders, Order Detail, Refunds, Disputes, Profile, and Checkout.
The requested 320x568, 360x640, 375x667, 390x844, 393x852, 414x896, and
430x932 browser/Simulator runs still require manual execution; the connected
browser surface was unavailable here. The manual pass must confirm the last
grid/card/button/comment remains above the nav, BottomNav navigation and safe
area remain correct, ImageViewer/modal restoration is intact, and Checkout has
no excess nav gap.

Commands:

- `npm run check:styles` — PASS.
- `npm run typecheck` — PASS.
- `npx cross-env VITE_API_BASE_URL=https://api.codemarket.example npm run build` — PASS; 624.43 kB JS bundle with the existing >500 kB warning.
- `git diff --check` — PASS.

# Bottom Navigation Overlap Final Audit (2026-09-02)

## Root cause and shared fix

The reported Home/Refund/Dispute overlap is the same shared layout defect:
the previous bottom padding lived on `.safe-area-main`, outside the
`.zaui-routes-item` element that actually owns `overflow-y: auto`. Pages with
trailing text or shorter content could mask the defect, but every route with a
fixed BottomNavigation had the same latent risk. The fix keeps
`.zaui-routes-item` as the sole scroll owner and puts the semantic clearance
there. `body` and `.zaui-page` remain `overflow: visible`; BottomNavigation
remains fixed.

BottomNavigation occupies `max(62px, 48px + env(safe-area-inset-bottom))`:
ZaUI's 48px baseline plus its safe-area padding, capped by the app's 62px
minimum. The scroll-owner clearance is that occupied height plus the 16px
page gap. Checkout uses only safe-area plus the 16px gap because its nav is
intentionally hidden. Safe-area is not double-counted.

## Route matrix (source-level)

| Route | BottomNav | Header | Root | Local vertical owner | Clearance |
|---|---|---|---|---|---|
| `/` | Yes | Yes | `Page min-h-page w-full min-w-0` | None | Shared route owner |
| `/products` | Yes | Yes | Same | None | Shared route owner |
| `/products/:id` | Yes | Yes | Same | None | Shared route owner |
| `/sellers/:slug` | Yes | Yes | Same | None | Shared route owner |
| `/cart` | Yes | Yes | Same | None | Shared route owner |
| `/checkout` | No | Yes | Same | None | Safe-area + gap |
| `/orders` | Yes | Yes | Same | None | Shared route owner |
| `/orders/:id` | Yes | Yes | Same | None | Shared route owner |
| `/refunds` | Yes | Yes | Same | None | Shared route owner |
| `/refunds/:id` | Yes | Yes | Same | None | Shared route owner |
| `/disputes` | Yes | Yes | Same | None | Shared route owner |
| `/disputes/:id` | Yes | Yes | Same | None | Shared route owner |
| `/profile` | Yes | Yes | Same | None | Shared route owner |
| `*` | Yes | Yes | Same | None | Shared route owner |

Gallery/card/image `overflow-hidden` and category/gallery `overflow-x-auto`
remain clipping or horizontal affordances only; they are not page scroll
owners. No route-specific padding, fake spacer, scrollbar hiding, or business
logic change was introduced.

## Verification status

`npm run check:styles`, `npm run typecheck`, `npm run build` (HTTPS
`VITE_API_BASE_URL`), `npm run test:unit`, and `git diff --check` pass. The
Chrome/browser runtime exposed no connected instance, so DevTools owner
detection, final-element hit tests, responsive screenshots, and Zalo Simulator
checks remain pending at 320x568, 360x640, 375x667, 390x844, 393x852, 414x896,
and 430x932. Real Zalo Android/iOS safe-area and modal/ImageViewer QA is also
still required.

# Bottom Navigation CSS Cascade Follow-up (2026-09-02)

## Current source and cascade

`AppSurface` applies `safe-area-main-with-bottom-nav` to the shared `<main>`
for every route where `BottomNav` is rendered, and
`safe-area-main-without-bottom-nav` for Checkout. The base declaration is:

```css
.safe-area-main {
  min-height: calc(100dvh - 52px);
  padding: var(--mini-main-top-offset) 16px 0;
}
```

The route-specific declarations intentionally target the child scroll owner:

```css
.safe-area-main-with-bottom-nav .zaui-routes-item {
  padding-bottom: calc(var(--mini-bottom-nav-height) + var(--mini-page-bottom-gap));
}
```

Therefore the `<main>` computed `padding-bottom` is `0px` by design; the
clearance is on `.zaui-routes-item`, where it contributes to that element's
`scrollHeight`. The two selectors do not compete on the same element, so the
`padding:` shorthand cannot erase the owner clearance. The build output
contains both selectors after the base rule. Tailwind has no utility matching
these semantic classes, and ZaUI only supplies the owner’s `overflow-y: auto`
baseline.

Specificity is `.safe-area-main` `(0,1,0)` versus the owner selector `(0,2,0)`;
there is no direct padding collision. No negative padding, malformed `calc()`,
undefined `--mini-main-bottom-offset`, or duplicate bottom-clearance rule was
found in the current source.

## Runtime gate

The requested Chrome DevTools runtime was unavailable in this environment
(no connected Chrome instance), so exact computed `main`/nav rectangles,
scrollHeight, final-element hit tests, and responsive screenshots cannot be
reported as verified. Static geometry is deterministic: the owner ends at the
viewport after the shared top offset, and its bottom padding is the actual
ZaUI navigation height plus a 16px gap. Re-run the runtime query from the
request on Home, Products, Orders, Refunds, and Disputes before marking the
visual acceptance matrix PASS.

# Chrome DevTools Runtime QA Correction (2026-09-02)

The previous sections were written before the Chrome DevTools connection was
available. The following measurements supersede the earlier runtime-pending
statements.

## Before-fix evidence

On the pre-fix Home route at 1536x703, the sole content scroll owner was
`.zaui-routes-item` (`scrollHeight=1637`, `clientHeight=671`). The final
product card ended at `663.1625px` while the fixed navigation started at
`641.2px`, producing `overlapPx=21.9625px` and
`visibleGapPx=-21.9625px`. The header had class
`zaui-header mini-app-header sticky top-0 z-10`; the winning computed
position was `sticky`, because Tailwind's `.sticky` rule overrode ZaUI's
`.zaui-header { position: fixed }`. That 68px header remained in document
flow and shifted the route geometry.

The temporary diagnostic `main.style.paddingBottom="200px"` changed only
`main.scrollHeight` (`703` to `903`); the route owner stayed at
`scrollHeight=1637`, and the overlap remained `21.9625px`. Hiding the fixed
navigation removed the obstruction. This proves that main padding was not on
the scroll surface and that the obstruction was the fixed navigation/header
layout, not a Home-only card issue.

An isolated runtime replay at 390x844 confirmed both contributions: restoring
the old no-clearance state changed the overlap to `31.675px`; temporarily
making the header `position:sticky` as well shifted `main.top` from `0` to
`69px` and changed overlap to `100.675px`. Removing both temporary styles
restored the fixed header and the positive `46.725px` gap.

## After-fix runtime geometry

`MobileHeader` no longer adds `sticky top-0 z-10`, so ZaUI's fixed header rule
wins. Bottom clearance is on the actual route owner. At 430x932 the runtime
values are: header `position=fixed`, `top=0`, `bottom=68`; main
`padding-bottom=0px`, `overflow-y=visible`; route owner
`.zaui-routes-item` `top=32`, `bottom=932`, `height=900`,
`overflow-y=auto`, `padding-bottom=78px`; fixed BottomNavigation
`top=870`, `bottom=932`, `height=62px`; `body overflow-y=visible`,
`html overflow-y=hidden`. The owner detector returns exactly one element.
Chrome reports `env(safe-area-inset-bottom)=0px`; the source still uses
`env(safe-area-inset-bottom, 0px)` and ZaUI supplies the safe-area variable.

## Route QA matrix (real DevTools runtime)

All rows below were scrolled by setting the measured owner to its exact
maximum and then measuring the final meaningful route element. A positive gap
means the content is above the fixed navigation.

| Route | BottomNav | Owner | Owner PB | Nav H | Gap | Result |
|---|---|---|---:|---:|---:|---|
| `/` | Yes | `.zaui-routes-item` | 78px | 62px | 47.15px @ 430 | PASS |
| `/products` | Yes | `.zaui-routes-item` | 78px | 62px | 78.20px @ 430 | PASS |
| `/products/landing-page-builder-kit` | Yes | `.zaui-routes-item` | 78px | 62px | 94.51px @ 430 | PASS |
| `/sellers/codemarket-studio` | Yes | `.zaui-routes-item` | 78px | 62px | 16.20px @ 430 | PASS |
| `/cart` (item state) | Yes | `.zaui-routes-item` | 78px | 62px | 562.40px @ 430 | PASS |
| `/orders` | Yes | `.zaui-routes-item` | 78px | 62px | 16.30px @ 430 | PASS |
| `/orders/:id` | Yes | `.zaui-routes-item` | 78px | 62px | 194.30px @ 430 | PASS |
| `/refunds` | Yes | `.zaui-routes-item` | 78px | 62px | 15.50px @ 430 | PASS |
| `/refunds/:id` | Yes | `.zaui-routes-item` | 78px | 62px | 15.70px @ 430 | PASS |
| `/disputes` | Yes | `.zaui-routes-item` | 78px | 62px | 477.20px @ 430 | PASS |
| `/disputes/:id` | Yes | `.zaui-routes-item` | 78px | 62px | 316.90px @ 430 | PASS |
| `/profile` | Yes | `.zaui-routes-item` | 78px | 62px | 468.40px @ 430 | PASS |
| `/checkout` | No | `.zaui-routes-item` | 16px | none | n/a | PASS |
| `*` (`/does-not-exist`) | Yes | `.zaui-routes-item` | 78px | 62px | 538.80px @ 390 | PASS |

The Home/Products long-data hit tests also passed at 320x568 (gaps
46.32px/77.90px), 360x640 (46.45px/77.92px), and 390x844
(46.73px/77.98px). At every tested viewport document horizontal overflow was
zero and the vertical-owner count was one.

## Interaction and regression checks

Chrome DevTools clicks successfully navigated the Home, Products, Cart,
Orders, and Profile BottomNavigation items; the cart badge rendered inside
the fixed nav (`1px` above the nav edge with `overflow: visible`) and was
restored to an empty cart after the check. A product detail seller link,
order detail, refund detail, and dispute detail were opened from real data.
The dispute attachment opened SecureImageViewer; while open both body and
the route owner were locked, and after clicking `Close` they restored to
`body overflow-y=visible` and owner `overflow-y=auto`. Profile logout opened
ConfirmModal; while open both scroll surfaces were locked and restoring
`Stay` returned the same owner. No payment was executed.

The latest console contains only React Router future-flag warnings, the
existing missing form-field id/name issue, and a favicon 404; no application
exception occurred after reload. Network requests for app/API data returned
200/204/304. Real Zalo WebView/native ZMP and iOS safe-area behavior remain
outside Chrome's proof and still require device/simulator QA.

# Shared Scroll Geometry Follow-up (2026-09-02)

The Chrome DevTools MCP connection was then used to audit the two regressions
introduced by the earlier clearance fix. The direct app target was
`http://localhost:2998`; the 2999 simulator wrapper was also listed, but
cross-origin geometry was measured in the direct app page.

## Root causes before the follow-up fix

### Top overlap

At 390x844, the fixed ZaUI header ended at `68px`, while the first Home hero
started at `32px`. The positive overlap was therefore `36px`. The shared
`--mini-main-top-offset` was `calc(32px + safe-area-top)`, although ZaUI's
header occupied `44px + safe-area-top` (`68px` in this Chrome runtime).

### Artificial short-page scrolling

On empty `/cart` at 390x844, `.zaui-routes-item` was the only overflowing
element: `clientHeight=812`, `scrollHeight=840`, `overflowPx=28`,
`paddingBottom=78px`. Its child `.zaui-page` had `height/min-height=762px`.
The full-height child plus the route-owner bottom clearance produced
`762 + 78 = 840px` of scroll content inside an 812px scrollport even though
the cart card was short. The document itself did not scroll.

## Runtime diagnostics (before source changes)

- Removing owner bottom padding changed owner scroll content from `840` to
  `762` and overflow from `28` to `0`, proving the clearance participated in
  the artificial range; it is still required for long pages.
- Removing the child `.zaui-page` min-height made the page natural height
  `307.7px` and owner overflow `0` while the 78px clearance remained.
- Increasing `main` padding-top by 100px moved the first Home element by
  100px without changing owner scrollHeight.
- Increasing owner padding-top by 100px moved the first element by 100px and
  increased owner scrollHeight by 100px, so owner top padding was rejected as
  the shared top-clearance mechanism.
- A final checkout probe found a 4px no-nav range caused by the first
  child's collapsed `mt-1` margin moving the page box. Temporary
  `display: flow-root` on `.zaui-page` removed that range.

## Final shared contract

`--mini-main-top-offset` now equals
`44px + var(--zaui-safe-area-inset-top, env(safe-area-inset-top, 0px))`.
The main padding places route content below the fixed header. The route owner
remains `.zaui-routes-item` with `overflow-y:auto` and max-height equal to the
viewport below that offset. Bottom clearance remains on that owner (78px with
BottomNavigation, safe-area plus the 16px gap on Checkout). The route
`.zaui-page` min-height subtracts the matching clearance, and `display:
flow-root` keeps first-child margins inside the page box. No scrollbar is
hidden and no global overflow band-aid was added.

## Post-fix Chrome DevTools MCP results

At 390x844 Home has header bottom/first content top `68/68px`, one overflowing
`.zaui-routes-item`, and at maximum scroll the final meaningful card is
`30.14px` above BottomNavigation. Empty Cart has owner `clientHeight=776`,
`scrollHeight=776`, `overflowPx=0`, and zero overflowing elements. Checkout
has no BottomNavigation and owner `776/776/0` at 390x844.

| Viewport | Home top gap | Home bottom gap | Home owner | Empty Cart client/scroll/overflow | Cart overflowing elements |
|---|---:|---:|---:|---:|---:|
| 320x568 | 0px | 29.90px | 1 | 500 / 500 / 0 | 0 |
| 390x844 | 0px | 30.14px | 1 | 776 / 776 / 0 | 0 |
| 430x932 | 0px | 29.86px | 1 | 864 / 864 / 0 | 0 |

The post-fix route matrix was exercised at 430x932 for `/`, `/products`,
`/cart`, `/orders`, `/refunds`, `/disputes`, `/profile`, product/seller/order/
refund/dispute details, `/checkout`, and a 404 route. Long routes had exactly
one overflowing route owner and a positive final-content gap; short routes had
no scroll range. Header clear was non-negative on every route and document
horizontal overflow was `0px`.

| Route | Header clear | Bottom clear | Short-page scroll | Overflowing owner count | Result |
|---|---:|---:|---|---:|---|
| `/` | 0px | 29.86px | n/a | 1 | PASS |
| `/products` | 4px | 16.02px | n/a | 1 | PASS |
| `/cart` (empty) | 16px | n/a | No | 0 | PASS |
| `/orders` | 4px | 16.30px | n/a | 1 | PASS |
| `/refunds` | 4px | 16.10px | n/a | 1 | PASS |
| `/disputes` | 4px | n/a | No | 0 | PASS |
| `/profile` | 0px | n/a | No | 0 | PASS |
| `/products/:id` | 0px | 30.12px | n/a | 1 | PASS |
| `/sellers/:slug` | 0px | 16.02px | n/a | 1 | PASS |
| `/orders/:id` | 0px | n/a | No | 0 | PASS |
| `/refunds/:id` | 4px | 16.40px | n/a | 1 | PASS |
| `/disputes/:id` | 4px | n/a | No | 0 | PASS |
| `/checkout` | 4px | nav hidden | No | 0 | PASS |
| `*` (404) | 0px | n/a | No | 0 | PASS |

ImageViewer (product fixture), ConfirmModal, and SecureImageViewer were opened
and closed through MCP. Their scroll locks restored HTML/body and the route
owner after close. Home and empty
Cart screenshots at 430x932 showed the header and fixed BottomNavigation in
the intended positions; only the long Home route displayed a scrollbar.

Console inspection found only existing React Router future-flag warnings in
the latest navigation. App/API requests returned 200/204/304 responses; no
application exception or failed app request was observed. Chrome reports zero
bottom safe-area inset, so native Zalo/iOS safe-area behavior remains a device
QA gate.

## Mini App Color System Final Audit (2026-09-02)

This section supersedes earlier color notes for the current source. The audit
was performed before editing `tailwind.config.js`, `globals.css`, and the two
affected components. The shared scroll/layout contract was kept unchanged.

### Overall Assessment

GOOD WITH FIXES. The existing palette is coherent and intentionally small.
Only verified WCAG AA failures and one hard-coded placeholder color were
changed; status semantics and layout geometry were preserved.

### Current Palette

| Semantic role | Current color | Defined at | Used by | Assessment |
|---|---|---|---|---|
| Brand / primary | `#1264d8` | Tailwind + ZaUI vars | CTA, active nav, selected chips, links | Consistent; keep |
| Brand strong | `#0b4cad` | Tailwind + ZaUI vars | prices, secondary actions, focus | Strong AA; keep |
| Canvas | `#f6f8fb` | Tailwind + globals | app background | Distinguishes white cards; keep |
| Surface | `#ffffff` | Tailwind | cards, inputs, nav | Coherent; keep |
| Border / divider | `#e4e9f0` | Tailwind + ZaUI header | cards, lists, header | Subtle but visible; keep |
| Text primary | `#152238` | Tailwind + globals | headings/body | 15.94:1 on white; keep |
| Text secondary | `#53647c` | Tailwind | descriptions/metadata | 6.03:1 on white; keep |
| Text muted | `#586a82` | Tailwind + ZaUI input vars | labels, dates, placeholder, image fallback | Updated from `#718198` for AA |
| Success | `#177a43` | Tailwind | paid/refunded/success badges | Updated from `#18864b` for soft-bg AA |
| Warning | `#965b00` | Tailwind | pending/expired/warning badges | Updated from `#a86200` for soft-bg AA |
| Danger | `#c63d3d` | Tailwind | errors/cancel/destructive | 4.59:1 on danger-soft; keep |
| Info background | `#edf5ff` | Tailwind | informational surfaces | Reuses blue family; keep |
| Success/warning/danger backgrounds | `#eaf8f0` / `#fff5df` / `#fff0f0` | Tailwind | status surfaces | Distinct, low-saturation; keep |

App-owned arbitrary colors were inventoried. The home hero gradient, warning
icon tint, QR black/white, dev-only environment pill, and neutral image
gradient are legitimate art-direction or test/runtime values. The image
fallback text `#93a2b5` was a duplicate muted role and now uses `text-muted`.
Profile's local blue gradient was replaced by the existing brand tokens.

### Contrast

Runtime computed colors were measured with Chrome DevTools MCP. Representative
ratios before and after the fix:

| Pair | Before | After | Result |
|---|---:|---:|---|
| muted / white | 3.97:1 | 5.53:1 | PASS |
| inactive BottomNav / white | 4.32:1 | 6.05:1 | PASS |
| ZaUI placeholder / white input | 1.89:1 | 5.53:1 | PASS |
| warning / warning-soft | 4.39:1 | 5.11:1 | PASS |
| success / success-soft | 4.22:1 | 4.92:1 | PASS |
| image placeholder / gradient | 2.33:1 | 4.95:1 (4.56:1 at darker end) | PASS |
| brand / white | 5.47:1 | 5.47:1 | PASS |
| brand-strong / white | 7.92:1 | 7.92:1 | PASS |

Placeholder and input helper text now reuse the darker muted color while
remaining visually secondary. Focus/error borders and control boundaries were
already supplied by ZaUI/project tokens and were not rewritten.

### Status Colors

The shared mapping remains unchanged: paid/refunded/resolved → success;
pending/processing/requested/approved/in-review → warning; cancelled/failed/
rejected → danger; open/info/refunded informational states → info/blue as
defined by `src/utils/status.ts`. Every badge retains a text label; color is
not the sole carrier of state.

### Brand Usage

Primary CTA uses filled brand blue; links and selected chips use blue text or
light-blue surfaces; BottomNavigation active state uses brand blue; prices use
brand-strong; inactive navigation is neutral gray. This preserves hierarchy
without making the entire screen saturated blue.

### Problems Found

- HIGH — `muted #718198` failed normal-text contrast on white and warning
surfaces. Darkened to `#586a82`.
- HIGH — ZaUI inactive navigation `#767a7f` and input placeholder/helper
  `#b9bdc1` failed AA. Scoped project overrides now use accessible muted
  values.
- HIGH — warning `#a86200` on `#fff5df` and success `#18864b` on `#eaf8f0`
  were below 4.5:1. Existing semantic tokens were darkened minimally.
- HIGH — product image fallback text `#93a2b5` was 2.33:1 on its neutral
  gradient. It now reuses `text-muted`.
- MEDIUM — Profile used a light local gradient and white/80 small text;
  endpoint contrast fell to 4.20:1 (white) and 3.25:1 (white/80). It now
  uses `brand-strong → brand`, an opaque white admin badge with brand-strong
  text, and full-opacity white email text.

### Changes

Files changed:

- `tailwind.config.js`: adjusted only `muted`, `success`, and `warning` tokens.
- `src/css/globals.css`: added scoped ZaUI bottom-nav, placeholder, and input
  helper color overrides.
- `src/components/marketplace/product-image.tsx`: removed the duplicate
  arbitrary fallback text color in favor of `text-muted`.
- `src/pages/profile/index.tsx`: reused brand tokens and strengthened small
  text/badge contrast.

No height, min-height, overflow, route geometry, safe-area, header,
BottomNavigation, `.zaui-routes-item`, or `.zaui-page` rules were changed by
this color audit.

### Payment Expired Screen

Before: the yellow warning card and recovery CTA were semantically correct,
but warning text was 4.39:1 and expiry metadata inherited the failing muted
color. After: the same warm warning surface remains (not converted to red),
warning text is 5.11:1, metadata is 5.53:1 on white (5.10:1 on the warning
surface) and remains readable, and the blue `Thanh toán lại` CTA remains dominant. The
secondary `Quay lại đơn mua` action remains light-blue/brand-strong.

### Route QA

Chrome DevTools MCP opened all current routes at `390x844`, `320x568`, and
`430x932`: `/`, `/products`, `/products/:id`, `/sellers/:slug`, `/cart`,
`/checkout`, `/orders`, `/orders/:id`, `/refunds`, `/refunds/:id`, `/disputes`,
`/disputes/:id`, and `/profile`. Representative snapshots and screenshots
confirmed readable cards, badges, prices, links, warning state, BottomNav,
placeholder images, and responsive wrapping. No real payment was attempted.

The direct app page returned only existing React Router future-flag warnings;
its app/API requests were 200/204/304 with no runtime exception. The simulator
wrapper also logged its expected initial iframe `404`, a fixture self-purchase
`POST /api/cart/items` `400`, and an expired-token `/api/auth/me` `401`; these
are existing bootstrap/fixture conditions and did not affect the rendered
color QA state.

### Layout Regression

All three viewports retained one intended vertical scroll owner: the
`.zaui-routes-item` (`overflow-y: auto`). Short Cart/Checkout had no artificial
scroll range, long routes retained a positive owner scroll range, and document
horizontal overflow remained `0`. Header and BottomNavigation remained fixed
and clear of content. Product ImageViewer was opened/closed through MCP; its
body/route lock behavior remained active while open and returned to the normal
route state after close. No global scrollbar hiding or overflow band-aid was
added.

### Commands

- `npm run check:styles` — PASS (no app-owned SCSS/Sass).
- `npm run typecheck` — PASS.
- `npm run build` — requires the documented HTTPS production API variable;
  passed with `VITE_API_BASE_URL=https://api.codemarket.example` (Vite emitted
  only the existing chunk-size advisory).
- `npm run test:unit` — PASS (2 files, 3 tests).
- `git diff --check` — PASS.

### Remaining Real-Zalo QA

Chrome exposes a zero bottom safe-area inset. Validate the same palette and
fixed-navigation adjacency in the real Zalo Mini App simulator/device,
especially iOS/Android safe-area variants and native font rendering.

## Mini App Button/Icon Final QA (2026-09-02)

### Overall Assessment

GOOD WITH FIXES. The source inventory covered 50 ZaUI `Button` declarations
and 9 native `button` declarations across pages and shared components. Before
the fix, 21 ZaUI buttons and 6 native controls had semantic icons; after the
fix, 24 ZaUI buttons and 6 native controls do. The three additions are narrow
semantic improvements, not decorative icon filling.

### Button/Icon Audit — Before Fix

| Route / surface | Action | Current | Recommendation | Reason |
|---|---|---|---|---|
| `/products` category error | Thử lại | text-only | ADD leading `zi-retry` | Matches the shared retry affordance and makes recovery scannable. |
| `/orders` | Hoàn tiền | text-only | ADD leading `zi-clock-1` | Distinguishes the adjacent post-purchase shortcut. |
| `/orders` | Tranh chấp | text-only | ADD leading `zi-warning-circle` | Distinguishes the adjacent destructive/support shortcut. |
| `/` | Xem tất cả | trailing `zi-chevron-right` | KEEP | Clear forward navigation. |
| Product detail | Thêm vào giỏ | leading `zi-plus-circle` | KEEP | Direct add-to-cart semantic. |
| Checkout | Áp dụng | leading `zi-check` | KEEP | Confirm/apply action in the coupon field; not a directional chevron. |
| Checkout | Mở PayOS | leading `zi-link` | KEEP | Existing ZaUI chain/link is the closest available open-link semantic. |
| Checkout / post-purchase | Sao chép, kiểm tra, tải xuống, tải file, tải ảnh, thêm file | matching ZaUI icons | KEEP | Icons materially identify utility actions. |
| Orders / refunds / disputes | Whole-card detail navigation | trailing `zi-chevron-right` | KEEP | One navigation affordance per card; no duplicate text icons. |
| Profile | Đơn mua, Hoàn tiền, Tranh chấp, Đăng xuất | matching ZaUI icons | KEEP | Existing list actions are coherent and now match Orders shortcuts. |
| Primary/confirmation actions | Tiếp tục thanh toán, Thanh toán lại, Quay lại, Hủy, Xác nhận, Đồng ý, Khám phá sản phẩm | text-only | KEEP text-only | Text is explicit; added icons would increase density without adding meaning. |

No confirmed icon replacement or removal was found. Back, close, gallery,
copy, attachment and icon-only controls already use accessible ZaUI/native
semantics.

### Icons Added

| Route | Action | Icon | Placement | Reason |
|---|---|---|---|---|
| `/products` | Thử lại (category load error) | `zi-retry` | Leading, 18px | Consistent recovery affordance with shared `ErrorState`. |
| `/orders` | Hoàn tiền | `zi-clock-1` | Leading, 18px | Refund/history shortcut recognition. |
| `/orders` | Tranh chấp | `zi-warning-circle` | Leading, 18px | Dispute/report shortcut recognition. |

### Text-only Buttons Retained

`Tiếp tục thanh toán`, `Thanh toán lại`, `Quay lại đơn mua`, `Quay lại`,
`Hủy`, `Xác nhận`, `Đồng ý`, `Khám phá sản phẩm`, `Xem thêm/Tải thêm`,
`Về trang chủ`, login, and category chips remain text-only. Their labels are
unambiguous primary/confirmation/navigation copy, so icons would not improve
understanding or scanability. Whole-card navigation keeps one trailing
chevron rather than duplicating it inside action text.

### Shared Components and ZaUI

The existing `ErrorState`, `PurchaseActions`, `DisputeAttachmentCard`,
`MobileHeader`, `BottomNavigation`, `ConfirmModal`, `ImageViewer`, and
`SecureImageViewer` patterns were reused. No generic button abstraction was
introduced. The installed `zmp-ui` version is `1.11.14`; every icon name used
by the Mini App (including `zi-retry`, `zi-clock-1`, and
`zi-warning-circle`) exists in `node_modules/zmp-ui/icon/index.d.ts`. No new
icon package or SVG library was added.

The 29 app-used names are: `zi-add-photo`, `zi-check`, `zi-chevron-right`,
`zi-clock-1`, `zi-close`, `zi-copy`, `zi-delete`, `zi-download`, `zi-file`,
`zi-home`, `zi-inbox`, `zi-info-circle`, `zi-leave`, `zi-link`, `zi-list-1`,
`zi-more-grid`, `zi-more-grid-solid`, `zi-photo`, `zi-plus-circle`,
`zi-reorder-solid`, `zi-retry`, `zi-search`, `zi-star`, `zi-star-solid`,
`zi-upload`, `zi-user`, `zi-user-solid`, `zi-warning`, and
`zi-warning-circle`.

Normal text actions use the ZaUI `prefixIcon`/`suffixIcon` API with 18px
semantic icons. Directional icons stay trailing; action icons stay leading.
ZaUI's current-color behavior keeps icon/text color aligned across primary,
secondary, danger, loading and disabled states. Icon-only actions retain
accessible names (`aria-label`/native labels), while decorative rating and
empty-state icons remain hidden from assistive technology.

### Runtime QA

Chrome DevTools MCP was used on `http://localhost:2998` (the active local
Mini App URL) at `390x844`, then `320x568` and `430x932`. The route matrix
covered `/`, `/products`, `/products/:id`, `/sellers/:slug`, `/cart`,
`/checkout`, `/orders`, `/orders/:id`, `/refunds`, `/refunds/:id`,
`/disputes`, `/disputes/:id`, `/profile`, and an unknown 404 path. Orders
runtime snapshots expose `zi_clock_1 Hoàn tiền` and
`zi_warning_circle Tranh chấp`; Product Detail exposes
`zi_plus_circle Thêm vào giỏ`; expired Order Detail retains the trailing
`zi-chevron-right` payment retry affordance.

Representative screenshots were taken for Home, Orders, Product Detail,
Checkout, Order Detail and Profile. The Product ImageViewer was opened and
closed through MCP: body/route locking engaged while visible and normal route
scrolling returned after close. ConfirmModal was opened/cancelled with body
scroll lock restored. Long pages retain one active `.zaui-routes-item` owner;
short pages have no artificial range. All matrix probes reported document
width equal to the viewport and no horizontal overflow. Header, BottomNav,
safe-area spacing, checkout no-nav behavior and existing scroll geometry were
not changed by this icon patch.

### Responsive Summary

`320x568`, `390x844`, and `430x932` all kept icon/text pairs centered without
wrapping, clipping or horizontal overflow. The narrow 320px Orders and Home
screens remain scrollable through `.zaui-routes-item`; short Cart, Checkout,
Profile and empty/error surfaces remain within the viewport.

### Console and Network

The final online direct-app navigation reported the pre-existing React Router
future-flag warnings plus Chrome's existing non-icon autofill issue for the
Search input (missing `id`/`name`). There were no React exceptions, missing
ZaUI icon warnings, broken SVGs, failed lazy chunks, or new icon-related
network requests. App/API requests were successful `200/204/304` responses.

### Commands

- `npm run check:styles` — PASS.
- `npm run typecheck` — PASS.
- `npm run build` — PASS with `VITE_API_BASE_URL=https://api.codemarket.example`;
  only the existing chunk-size advisory remains.
- `npm run test:unit` — PASS (2 files, 3 tests).
- `git diff --check` — PASS.

### Remaining QA

Only real-Zalo/device-specific validation remains: native Android/iOS font
rendering, safe-area variants and simulator interaction with the same ZaUI
icon font. No production deployment was performed.
