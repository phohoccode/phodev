export const ADMIN_ACTION_COUNTS_CHANGED_EVENT =
  "codemarket:admin-action-counts-changed";

export function notifyAdminActionCountsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ADMIN_ACTION_COUNTS_CHANGED_EVENT));
}

export function formatActionBadgeCount(count: number) {
  return count > 99 ? "99+" : String(count);
}

/** @deprecated Use formatActionBadgeCount for Admin and Seller queues. */
export const formatAdminBadgeCount = formatActionBadgeCount;
