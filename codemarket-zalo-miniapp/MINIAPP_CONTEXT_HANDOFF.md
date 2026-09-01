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
