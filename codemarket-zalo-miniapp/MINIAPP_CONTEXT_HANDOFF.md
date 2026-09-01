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
