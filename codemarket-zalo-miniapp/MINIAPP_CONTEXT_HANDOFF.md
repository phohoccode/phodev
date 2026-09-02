# Zalo Mini App Context Handoff

## Pending payment recovery

The durable buyer payment flow is:

`Checkout -> Order -> /checkout?orderId=<orderId>`

An existing pending order is opened from Order Detail through a primary
`Tiếp tục thanh toán` or `Thanh toán lại` action. Opening Order Detail or the
Orders list never creates a PayOS payment.

The shared Checkout screen resolves the current buyer-owned payment state from
the backend. It does not require the current cart, navigation state, coupon
state, or a previous React memory object. It reuses the persisted PayOS
presentation when the payment is active and keeps the existing QR, transfer
details, status-check, payOS-link, and cancellation actions.

The backend exposes the safe capability `paymentAction`:

- `RESUME`: an active PayOS payment can be reopened with the same link and QR.
- `RETRY`: no reusable payment remains; an explicit retry may create a new
  link after backend checks the order and payment state.
- `NONE`: the order is not payable, including paid, cancelled, or refunded
  orders and pending orders whose coupon reservation can no longer be used.

PayOS webhook finalization remains authoritative. An expired payment with a
provider identifier is reconciled before retry; provider-paid state follows
the existing idempotent finalization path, while a provider-terminal state can
release the intent key for one new payment attempt. Ownership checks remain on
the backend, and payment amount, order snapshot, coupon lifecycle, and provider
secrets are never taken from route or cart data.

Invariant: the Payment Screen must always be recoverable from durable backend
state and must never rely solely on navigation memory. Browser refresh and a
Mini App restart must resolve the payment by `orderId` without blindly creating
another PayOS link.

## Production hardening baseline (2026-09-01)

The source-level findings from `MINIAPP_FULL_AUDIT.md` were processed through
Phases A–E without changing payment authority or private-file boundaries.

- `POST /api/payments/mock` is denied in production at both controller and
  service boundaries. A backend unit test proves the production controller
  rejects the call before invoking the payment service; development/test
  delegation remains available for controlled fixtures.
- The Mini App pins local `typescript@5.7.2` and has a Vitest unit-test script.
  `npm run typecheck` invokes the repository-local compiler.
- Product load-more uses cancellation and query-version identity. Categories,
  refund detail and dispute detail have normalized retryable error states.
- Orders, refunds and disputes use bounded page contracts with Mini App
  continuation/load-more. The web frontend adapts the bounded `/orders` page
  response to its existing first-page consumer.
- Download telemetry is recorded only after entitlement and stream preparation;
  the current event is explicitly defined as a started download.
- Buyer-facing order/dispute responses use explicit safe projections and omit
  raw user/author relations, seller user IDs and unnecessary internal fields.
- Runtime-critical ZMP packages are pinned, stale SCSS CLI metadata is removed,
  repeated Tailwind values use project tokens, and currency formatting
  normalizes negative zero.

Non-negotiable invariants remain: backend payment/webhook/reconcile authority,
idempotency and active-payment reuse, buyer ownership/participant checks,
private storage keys never exposed to the Mini App, centralized auth/cart/error
state, ZaUI-first primitives, Tailwind-first styling and no production deploy.

Release status: **READY FOR MANUAL DEVICE QA**, not production-approved. Pending
manual gates are real Zalo Android/iOS auth and permission behavior, PayOS
sandbox/webhook/restart, Blob/PDF/download behavior, ImageViewer geometry and
scroll lock, safe-area/responsive checks, production CORS/network settings and
CSP origin inventory before any directive tightening. Integration tests require
an explicitly provided MySQL database whose name ends in `_test`.

Dependency note: `npm audit --omit=dev` currently reports five moderate
transitive advisories through the pinned ZMP/ZaUI dependency tree; do not
downgrade or force-upgrade these runtime packages without vendor compatibility
review.

## Clean architecture refactor baseline (2026-09-01)

The follow-up F-015 refactor keeps the existing service, auth, cart, payment,
private attachment and ZaUI boundaries intact. Async/business orchestration is
now isolated in focused domain hooks:

- `pages/checkout/use-checkout.ts` owns cart/order loading, payment polling and
  resume, reconciliation, cancellation, coupon mutations and safe feedback.
- `pages/products/use-product-detail.ts` owns product loading, gallery state,
  secure viewer state and authenticated add-to-cart recovery.
- `pages/sellers/use-seller-storefront.ts` owns seller/product loading,
  cancellation, retry and bounded continuation.
- `pages/disputes/use-dispute-detail.ts` owns dispute loading and attachment
  projection; existing secure preview/document hooks remain the private Blob
  boundary.
- `pages/cart/use-cart.ts`, `pages/orders/use-order-detail.ts`,
  `pages/refunds/use-refund-list.ts` and `pages/refunds/use-refund-detail.ts`
  own post-purchase/cart async lifecycle and retry state.
- `pages/checkout/status.ts` contains pure payment status presentation rules,
  covered by focused unit tests.

Pages remain responsible for route parameters, navigation and explicit UI
composition. No generic entity abstraction, new UI library, schema change,
migration or deployment was introduced. Payment authority, active-payment reuse,
idempotency, cart reactivity, private attachment authorization and object URL
cleanup remain unchanged.

Residual F-015 debt is limited to intentionally explicit JSX/presentation
density and existing shared patterns that do not yet have a proven reusable
boundary. Release status remains **READY FOR MANUAL DEVICE QA**, not production
approved.

## Product review presentation audit (2026-09-02)

Product detail now composes `components/marketplace/review-section.tsx` for the
review summary and newest three review items. It uses only the mapped public
fields (`rating`, `content`, `createdAt`, `fullName`, `username`, `avatarUrl`)
plus the product's authoritative `averageRating` and `reviewCount`. `FallbackAvatar`,
ZaUI `Box`/`Text`/`Icon`, `EmptyState`, and the existing Tailwind tokens are
reused; content wraps without truncation and no new dependency or SCSS was
introduced.

The page does not load reviews independently, so product `LoadingState` and
`ErrorState` remain the only loading/error boundary. The backend review
serializer's extra raw fields (including user/review identifiers and status)
are intentionally projected out by the Mini App mapper and are not rendered.
Verified purchase, seller response, updated date, rating distribution, and
pagination/“xem thêm” remain unsupported by the current contract.

## Vertical scroll ownership audit (2026-09-02)

ZaUI's `.zaui-routes-item` is the deliberate page-content scroll owner through
`max-height: 100vh` and `overflow-y: auto`. ZaUI also set `body { height: 100%;
overflow: auto; }`, which created the second document scrollbar alongside the
route item; `.mini-app-shell` and `.safe-area-main` supplied the viewport-sized
content that exposed it. The app-owned global override now sets `body {
overflow: visible; }`, leaving exactly one page scroll surface without hiding
scrollbars or changing safe-area/header/bottom-navigation layout. `.zaui-page`
continues to use the existing `overflow: visible` override, while overlay
scroll-lock still temporarily locks and restores the body plus discovered route
owner for ImageViewer/modal flows.

## Bottom navigation clearance audit (2026-09-02)

The fixed ZaUI BottomNavigation measures `max(62px, 48px + safe-area)` because
the project sets a 62px minimum over ZaUI's 48px content baseline. Previously,
`.safe-area-main`'s `72px + safe-area` bottom padding sat outside the
`.zaui-routes-item` scroll surface, so its effective clearance was zero and the
last page content could remain behind the fixed nav. The shared AppShell now
marks routes with or without BottomNavigation, and globals apply the semantic
nav-height plus 16px gap directly on `.zaui-routes-item`, the route scroll
owner. The route scrollport is also
constrained to the available viewport below the shared main top offset.
Checkout gets only safe-area plus the normal page gap, while all other routes
get the actual nav clearance. No new scroll owner, per-page padding, spacer, or
scrollbar-hiding workaround was introduced.

## Home-only BottomNavigation follow-up (2026-09-02)

Current source inspection finds no Home-specific vertical overflow, height,
padding, or scroll-owner divergence from Products. Both use
`Page className="min-h-page w-full min-w-0"` under the same AnimationRoutes
owner; Home's hero clipping is non-vertical and its ProductGrid/ProductCard
remain normal flow. The shared scroll-owner clearance computes to 78px at a zero bottom
safe-area inset. Because the connected Chrome runtime exposed no browser
instance, the reported Home-only screenshot could not be verified with
DevTools, and no additional Home spacer/padding was added without evidence.

## Profile role badge audit (2026-09-02)

`ProfileContent` uses the authenticated `user` from `useMiniAppAuth()` and its
lower-case `user.role.name` union (`user | seller | admin`). The former static
account `List.Item` was only a role indicator (no click/navigation) and has
been removed. Admin users now receive a non-interactive `Quản trị viên` badge
inside the profile identity header; normal users and sellers receive no
placeholder or raw enum. Logout, auth/session data, navigation, and backend
authorization remain unchanged. The header flexes and wraps at narrow widths
without introducing horizontal overflow.

## Shared scroll geometry follow-up (2026-09-02)

Chrome DevTools MCP runtime QA reproduced and fixed the follow-up shared
layout issues. Before the fix, Home at 390x844 had a fixed-header bottom of
68px and first content at 32px (36px overlap). Empty Cart had
`.zaui-routes-item` clientHeight 812, scrollHeight 840 and 28px artificial
overflow from its 762px full/min-height page plus 78px owner clearance.
Runtime probes proved that removing owner padding removed the range, removing
the child min-height removed it while retaining clearance, main top padding
moved content without changing owner scrollHeight, and owner top padding
increased scrollHeight. Owner top padding was therefore not used.

The final contract uses the ZaUI header occupied height for
`--mini-main-top-offset` (`44px + var(--zaui-safe-area-inset-top, env(...))`),
keeps `.zaui-routes-item` as the sole vertical page owner, and subtracts the
matching BottomNavigation/no-nav clearance from `.zaui-page` min-height. The
page is also `display: flow-root` so first-child margins cannot collapse into
the owner (this removed the 4px empty-checkout range). No scrollbar hiding,
global overflow lock, spacer or per-page padding was added.

Chrome MCP post-fix checks passed at 320x568, 390x844 and 430x932: Home starts
at the 68px header boundary, has one intended overflowing owner and leaves
about 30px before the fixed nav at maximum scroll; empty Cart has equal owner
client/scroll heights and no overflowing element; Checkout has no nav and no
short-page scroll range. Route, BottomNav, ImageViewer, ConfirmModal and
SecureImageViewer
regressions were exercised. Chrome's bottom safe-area inset is zero; native
Zalo/iOS safe-area QA remains required.
