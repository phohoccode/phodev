# Zalo Mini App User-Facing Error Audit

Status: Completed

## Confirmed problem

When adding a seller's own product to the cart, the backend returns the safe business message:

`Bạn không thể mua sản phẩm của chính mình.`

The Mini App previously discarded the caught error and always showed:

`Không thể thêm sản phẩm vào giỏ hàng. Vui lòng thử lại.`

The add-to-cart flow now preserves the backend message and keeps cart state unchanged on failure.

## Root cause

Mutation handlers commonly ignored the caught error and passed a feature fallback directly to `showError`. The API client retained the HTTP status but did not support `message: string[]`, and there was no shared policy for deciding whether a backend message was safe to display.

## Backend contract

The backend `HttpExceptionFilter` returns:

```text
{
  success: false,
  statusCode: number,
  code?: string,
  maintenance?: object,
  message: string | string[],
  path: string,
  timestamp: string
}
```

The backend already translates validation and technical exception text and sanitizes 5xx responses. No backend change was required.

## Normalization architecture

```text
Backend response
  -> ApiClient (status/code/message[] preserved)
  -> apiErrorFromPayload()
  -> normalizeApiError()
  -> getUserFacingErrorMessage()
  -> ErrorState / inline field message / ZaUI Snackbar
```

`codemarket-zalo-miniapp/src/services/api/errors.ts` is the single UI message boundary. Components no longer inspect transport error shapes or maintain feature-specific backend parsing.

## Safe message policy

- Safe localized 4xx business, permission, resource and conflict messages are preserved.
- Validation arrays are deduplicated and only safe localized entries are retained; raw class-validator English is discarded.
- 401 responses use the existing auth/session flow. Login-specific safe copy remains available for auth endpoints, while expired sessions do not create duplicate mutation Snackbars.
- 429 responses use the rate-limit copy unless the backend supplies a better safe localized message.
- 5xx responses use a safe fallback, except structured maintenance responses, whose safe maintenance message is preserved.
- Network, timeout, invalid response, provider and unknown errors use feature fallbacks or standardized safe copy.
- Error code, path, timestamp, stack, SQL, Prisma, R2/storage, JWT, filesystem and payment-provider details are never rendered as user copy.

## Feature audit

| Feature | User-facing behavior |
| --- | --- |
| Cart | Add, remove and clear failures preserve safe backend business messages; network/internal failures use action fallbacks. |
| Product detail | Add-to-cart no longer hides ownership, availability or conflict errors; initial load uses `ErrorState`. |
| Checkout | Order, payment, cancellation, polling and coupon failures use centralized normalization; coupon validation stays inline. |
| Payment | PayOS/provider/internal details remain hidden; safe order/payment state messages may be shown. |
| Orders | Initial list/detail failures use normalized `ErrorState` copy. |
| Reviews | Eligibility failures are visible inline; submit failures use a normalized Snackbar. |
| Refunds | Submit failures stay inline and are not duplicated in the confirmation modal. |
| Disputes | Submit failures stay inline and are not duplicated in the confirmation modal; private attachment errors remain generic. |
| Downloads | Secure file failures use a generic fallback and never expose storage details. |
| Auth | Dedicated AuthPrompt/session-expiry UX remains authoritative; mutation 401s do not create duplicate Snackbars. |
| Seller storefront | Seller/product loading failures use normalized copy while preserving the existing not-found state. |

## Validation and presentation rules

- Initial data-load failures render through `ErrorState`.
- Mutation failures use the existing ZaUI Snackbar unless a field-level message is more useful.
- Coupon validation is inline under the coupon controls.
- Refund/dispute failures are inline and hidden from the confirmation modal while the modal is closed.
- Messages are passed as plain text to ZaUI components.
- Snackbar dedupe behavior and all business logic remain unchanged.

## Security result

- Raw Prisma, SQL, stack trace, R2/storage, JWT and provider errors are filtered or replaced before UI rendering.
- `path` and `timestamp` remain transport metadata and are not exposed through the message helpers.
- Technical attachment decoding/request errors remain generic; debug diagnostics are limited to the existing development-only console branch.

## Files changed

- `src/types/api.ts`
- `src/services/api/client.ts`
- `src/services/api/errors.ts`
- `src/services/api/index.ts`
- Cart, checkout, marketplace, order, refund, dispute, auth and post-purchase call sites.
- `PROJECT_CONTEXT_HANDOFF.md`

## Verification

- `npm run typecheck` passed.
- `npm run check:styles` passed.
- Production build passed with `VITE_API_BASE_URL=https://api.phodev.xyz/api` and `VITE_MINI_APP_ENV=production`.
- Default build was correctly rejected because no safe production API URL was provided.
- `git diff --check` passed.
- No deploy, backend/schema change or dependency change was made.

## Remaining manual checks

Real Zalo device authentication, production network/CORS behavior, PayOS provider behavior and interactive Mini App QA remain environment-dependent release checks.
