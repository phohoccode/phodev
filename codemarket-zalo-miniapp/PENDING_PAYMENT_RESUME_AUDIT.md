# Pending Order Payment Resume UX Result

Status: Completed for source implementation; real PayOS and device QA remain manual.

## Confirmed UX gap

Checkout already had the payment screen, but a pending order opened from Order
Detail had no path back to that screen.

## Pre-audit architecture

- Orders are created from the current cart through `POST /api/orders`.
- PayOS payment records are persisted in the `Payment` model. There is no
  separate Prisma `PaymentIntent` model; `intentKey = payos:<orderId>` provides
  the idempotent intent claim.
- Safe presentation fields (`checkoutUrl`, `qrCode`, amount, order code,
  expiry, and provider bank data) are persisted in the payment record.
- The shared payment route is `/checkout?orderId=...` and loads
  `GET /api/payments/orders/:orderId/status` on mount.

## Final flow

`Orders -> pending Order Detail -> RESUME/RETRY capability -> shared Checkout`

Active payments reuse the existing PayOS record. Expired or terminal payments
use an explicit retry action. Paid, cancelled, and refunded orders do not show
a payment CTA.

## Changes

- Added `paymentAction` and safe `paymentExpiresAt` capability data to order and
  payment-status responses.
- Kept full payment details out of the Orders list query; details are resolved
  by the Order Detail and Checkout flows.
- Added the primary pending-order CTA and loading state in Order Detail.
- Removed the cart refresh dependency when Checkout is opened with `orderId`.
- Added explicit recovery and `Thanh toán lại` states for missing, failed, or
  expired payment records.
- Suppressed retry capability when the existing coupon reservation has already
  been released or expired under current business rules, with a safe
  non-payable explanation in Order Detail.
- Made PayOS intent reuse expiry-aware and reconciled provider state before an
  expired retry when an identifier is available.
- Preserved a still-valid coupon reservation during that explicit retry; expired
  or released reservations remain non-retryable under the existing order rules.
- Preserved webhook finalization, server-side amount/ownership checks, coupon
  snapshots, and existing idempotency/locking behavior. No Prisma migration was
  required.

## Verification

- Mini App `npm run typecheck`: passed.
- Mini App `npm run check:styles`: passed.
- Mini App production build with an HTTPS placeholder API: passed.
- Backend `npm run build`: passed.
- Backend `npx prisma validate`: passed.
- `git diff --check`: passed.
- Real-money, PayOS webhook, browser viewport, and real Zalo device scenarios
  were not executed automatically.
