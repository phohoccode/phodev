export const SELLER_ACTION_COUNTS_CHANGED_EVENT =
  "codemarket:seller-action-counts-changed";

export function notifySellerActionCountsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SELLER_ACTION_COUNTS_CHANGED_EVENT));
}
