# Zalo Mini App Modal / User Action Audit Result

Status: Partially completed

The action audit and interaction changes are complete. Browser viewport, Zalo
back-button and real-device interaction checks remain manual follow-ups.

## Audit Summary

| Pattern | Actual actions |
| --- | --- |
| Confirm Modal | Clear cart, final refund request, final dispute submission, logout, final Zalo account linking |
| Information Modal | None required by the current flows |
| Sheet | ZaUI `Select` owns dispute-reason selection; no action menu or sort/filter sheet exists |
| Snackbar | Add/remove cart item, apply/remove coupon, review submitted, refund submitted, dispute submitted |
| Inline | Coupon/API errors, review/refund/dispute validation and request errors |
| No confirmation | Search, category, sort, product/seller navigation, add to cart, checkout CTA, PayOS, status retry, download, file selection and review submission |

## Action Matrix

| Feature | Action | Risk | Reversible | Final UX | Reason |
| --- | --- | --- | --- | --- | --- |
| Authentication | Continue with Zalo / retry | Low | Yes | Immediate action or `ErrorState` retry | Authentication is already an explicit user action; no destructive consequence. |
| Authentication | Link Zalo to CodeMarket | High | No | Confirm Modal | Creates a lasting identity association after the user reviews the safe email display. |
| Profile | Logout | Medium | Yes, by logging in again | Confirm Modal | Protects the private CodeMarket session from an accidental tap. |
| Marketplace | Search, category, sort | None | Yes | Immediate action / ZaUI `Select` for sort | These are browsing controls and modal confirmation would add friction. |
| Marketplace | Add to cart | Low | Yes | Immediate action + Snackbar | The item can be removed and the action is already explicit. |
| Marketplace | Open product or seller | None | Yes | Immediate navigation | Navigation has no destructive side effect. |
| Cart | Remove one item | Low | Yes | Immediate action + Snackbar | A single item is easy to add again and has no separate financial mutation. |
| Cart | Clear all items | Medium | Harder | Confirm Modal + Snackbar | Removes the complete cart state and is easy to tap accidentally. |
| Cart | Continue checkout | Medium | Yes before submit | Immediate navigation | Checkout review and the final payment CTA provide the required explicit confirmation. |
| Checkout | Apply or remove coupon | Low | Yes | Immediate API action + Snackbar / inline error | Coupon state can be changed again and does not need redundant confirmation. |
| Checkout | Create payment / open PayOS | High | Backend-controlled | Immediate final CTA / PayOS page | The checkout summary is the confirmation step; frontend does not infer payment success. |
| Checkout | Check payment status | None | Yes | Immediate retry action | Read-only refresh. |
| Orders | Open order | None | Yes | Immediate navigation | Read-only navigation. |
| Orders | Cancel pending order | N/A | N/A | Not implemented | No buyer cancel action or endpoint exists in the current Mini App. |
| Orders | Secure download / open attachment | Low | Yes | Immediate action + loading/error feedback | Download does not alter purchase state; no confirmation fatigue. |
| Reviews | Submit review | Low | Yes if backend permits editing | Immediate action + Snackbar | The action label is explicit and no delete/edit flow exists here. |
| Reviews | Edit or delete review | N/A | N/A | Not implemented | No buyer edit/delete action exists in the current source. |
| Refund | Final submit request | High | No | Confirm Modal + Snackbar / inline error | Creates a real refund request; copy states that it is sent for processing, not instant refund. |
| Refund | Cancel draft | N/A | N/A | Not implemented | No draft cancellation action exists. |
| Dispute | Final create request | High | No | Confirm Modal + Snackbar / inline error | Sends the description and evidence for support review. |
| Dispute | Add local attachment | Low | Yes | Immediate file picker | Files are local draft state before submit. |
| Dispute | Remove local attachment | N/A | N/A | No action currently exposed | No attachment-removal control exists; persisted attachment deletion is not exposed. |
| Permissions | File picker / Zalo permissions | System-controlled | N/A | Native/system prompt when required | Custom Modal must not replace a Zalo permission prompt. |

## Confirm Modals Implemented

### Clear Cart

- Trigger: `Xóa tất cả` in the cart header.
- Title: `Xóa toàn bộ giỏ hàng?`
- Message: Names the current item count and explains that all products will be removed.
- Cancel: `Giữ lại`.
- Confirm: `Xóa tất cả` with ZaUI danger styling.

### Refund Request

- Trigger: Valid final `Gửi yêu cầu hoàn tiền` action.
- Title: `Gửi yêu cầu hoàn tiền?`
- Message: Asks the buyer to review the details and explains that the request goes to the processing team.
- Cancel: `Kiểm tra lại`.
- Confirm: `Gửi yêu cầu`.

### Dispute

- Trigger: Valid final `Gửi tranh chấp` action.
- Title: `Gửi tranh chấp?`
- Message: Explains that the submitted information and evidence will be used for review.
- Cancel: `Kiểm tra lại`.
- Confirm: `Gửi tranh chấp`.

### Logout

- Trigger: `Đăng xuất` in Profile.
- Title: `Đăng xuất?`
- Message: Explains that the buyer must sign in again to access cart, orders and account data.
- Cancel: `Ở lại`.
- Confirm: `Đăng xuất`.

### Account Linking

- Trigger: Submit of the CodeMarket account-link form.
- Title: `Liên kết tài khoản?`
- Message: Shows the entered email and asks the buyer to review it before creating the lasting link.
- Cancel: `Kiểm tra lại`.
- Confirm: `Liên kết tài khoản`.

## Shared Modal Architecture

`src/components/feedback/confirm-modal.tsx` is a thin reusable wrapper over the
installed ZaUI `Modal`. It uses explicit action labels, danger styling for
destructive confirmations, safe backdrop dismissal, vertical mobile actions and
`unmountOnClose`. API-backed confirmations keep both actions disabled while
pending and close only after a successful request. A package typing omission for
the runtime-supported `loading` action prop is isolated in this wrapper; no
`node_modules` or custom portal engine was changed.

## Intentionally No Modal

- Single-item cart removal, add to cart, search, category, sort, coupon changes,
  secure downloads, file selection, review submit, navigation and PayOS opening.
- API errors stay inline or in existing `ErrorState` surfaces; a Modal is not used
  as a generic error dialog.
- No browser-native `window.confirm`, `confirm`, `alert` or `window.alert` usage
  exists in `src`.

## Files Modified

- `src/components/feedback/confirm-modal.tsx`
- `src/components/feedback/index.ts`
- `src/components/auth/auth-prompt.tsx`
- `src/components/post-purchase/purchase-actions.tsx`
- `src/pages/cart/index.tsx`
- `src/pages/checkout/index.tsx`
- `src/pages/products/detail.tsx`
- `src/pages/profile/index.tsx`
- `MODAL_USER_ACTION_AUDIT.md`

## Backend Changes

None. Existing API endpoints remain authoritative for cart, identity linking,
refund and dispute state.

## Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm run check:styles` | Passed. |
| `git diff --check` | Passed. |
| Browser/device QA at 320-430px | Not run in this environment. ZaUI modal actions use a vertical layout to prevent narrow-screen overflow. |
| Production deploy | Not run. |
