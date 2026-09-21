import type {
  AdminCategory,
  AdminActionCounts,
  AdminChatConversation,
  AdminChatReport,
  AdminChatReportsResult,
  AdminChatReportStatus,
  AdminOrder,
  AdminProduct,
  AdminProductFile,
  AdminProductFileSummaryResult,
  AdminProductFileInventoryItem,
  AdminProductFilesResult,
  AdminReport,
  AdminReview,
  AdminSeller,
  AdminUser,
  Announcement,
  AnnouncementType,
  AuditLog,
  CursorPageResult,
  PageResult,
  R2CleanupBucket,
  R2CleanupBulkRetryResult,
  R2CleanupJob,
  R2CleanupJobStatus,
  R2CleanupSummary,
} from "@/types/admin";
import { notifyAdminActionCountsChanged } from "./admin-action-counts";
import type { UserRole } from "@/types/user";
import type {
  PayoutRequest,
  SellerTransaction,
  SellerWalletAdjustment,
  SellerWalletAdjustmentDirection,
  SellerWalletAdjustmentReason,
  SellerWalletAdjustmentReferenceType,
  SellerWallet,
} from "@/types/seller";
import type { SellerStatus } from "@/types/seller";
import type { Refund, RefundPage, RefundStatus } from "@/types/refund";
import type { OrderPaymentStatus } from "@/types/order";
import { apiErrorFromResponse, apiRequest, authenticatedFetch } from "./api";
import { PUBLIC_API_BASE_URL } from "./constants";

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}

export const adminApi = {
  r2CleanupSummary() {
    return apiRequest<R2CleanupSummary>("/admin/system/r2-cleanup/summary");
  },
  r2CleanupJobs(
    params: {
      status?: R2CleanupJobStatus | "";
      bucket?: R2CleanupBucket | "";
      reason?: string;
      createdFrom?: string;
      createdTo?: string;
      updatedFrom?: string;
      updatedTo?: string;
      sortBy?: "createdAt" | "updatedAt" | "nextAttemptAt" | "attempts";
      sortOrder?: "asc" | "desc";
      page?: number;
      limit?: number;
    } = {},
  ) {
    return apiRequest<PageResult<R2CleanupJob>>(
      `/admin/system/r2-cleanup/jobs${qs(params)}`,
    );
  },
  r2CleanupJob(id: string) {
    return apiRequest<R2CleanupJob>(`/admin/system/r2-cleanup/jobs/${id}`);
  },
  retryR2CleanupJob(id: string) {
    return apiRequest<R2CleanupJob>(
      `/admin/system/r2-cleanup/jobs/${id}/retry`,
      { method: "POST" },
    );
  },
  retryR2CleanupJobs(ids: string[]) {
    return apiRequest<R2CleanupBulkRetryResult>(
      "/admin/system/r2-cleanup/jobs/retry-failed",
      { method: "POST", body: JSON.stringify({ ids }) },
    );
  },
  actionCounts() {
    return apiRequest<AdminActionCounts>("/admin/action-counts");
  },
  users(
    params: {
      q?: string;
      status?: "active" | "blocked";
      role?: UserRole;
      page?: number;
    } = {},
  ) {
    return apiRequest<PageResult<AdminUser>>(`/admin/users${qs(params)}`, {});
  },
  updateUserStatus(id: string, status: "active" | "blocked") {
    return apiRequest<AdminUser>(`/admin/users/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },
  updateUserRole(id: string, role: UserRole) {
    return apiRequest<AdminUser>(`/admin/users/${id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
  },
  sellers(
    params: { q?: string; status?: SellerStatus | ""; page?: number } = {},
  ) {
    return apiRequest<PageResult<AdminSeller>>(`/admin/sellers${qs(params)}`);
  },
  seller(id: string) {
    return apiRequest<AdminSeller>(`/admin/sellers/${id}`);
  },
  sellerWallet(id: string) {
    return apiRequest<SellerWallet>(`/admin/sellers/${id}/wallet`);
  },
  walletAdjustments(
    sellerId: string,
    params: { page?: number; limit?: number } = {},
  ) {
    return apiRequest<PageResult<SellerWalletAdjustment>>(
      `/admin/sellers/${sellerId}/wallet-adjustments${qs(params)}`,
    );
  },
  createWalletAdjustment(
    sellerId: string,
    payload: {
      direction: SellerWalletAdjustmentDirection;
      amount: string;
      reason: SellerWalletAdjustmentReason;
      note: string;
      referenceType?: SellerWalletAdjustmentReferenceType;
      referenceId?: string;
      idempotencyKey: string;
    },
  ) {
    return apiRequest<SellerWalletAdjustment>(
      `/admin/sellers/${sellerId}/wallet-adjustments`,
      { method: "POST", body: JSON.stringify(payload) },
    );
  },
  async updateSellerStatus(id: string, status: SellerStatus) {
    const result = await apiRequest<AdminSeller>(
      `/admin/sellers/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ status }),
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  products(
    params: {
      q?: string;
      status?: AdminProduct["status"];
      page?: number;
    } = {},
  ) {
    return apiRequest<PageResult<AdminProduct>>(`/admin/products${qs(params)}`);
  },
  /** @deprecated Use productFileSummary and productVersionHistory. */
  productFiles(productId: string) {
    return apiRequest<AdminProductFilesResult>(
      `/admin/products/${productId}/files`,
    );
  },
  productFileSummary(productId: string) {
    return apiRequest<AdminProductFileSummaryResult>(
      `/admin/products/${productId}/files/current`,
    );
  },
  productVersionHistory(
    productId: string,
    params: { cursor?: string; limit?: number } = {},
  ) {
    return apiRequest<CursorPageResult<AdminProductFile>>(
      `/admin/products/${productId}/versions${qs(params)}`,
    );
  },
  productFileInventory(
    params: {
      q?: string;
      seller?: string;
      state?: "current" | "historical" | "";
      fileType?: "zip" | "rar" | "";
      productStatus?: AdminProduct["status"] | "";
      fromDate?: string;
      toDate?: string;
      minSize?: number;
      maxSize?: number;
      page?: number;
      limit?: number;
    } = {},
  ) {
    return apiRequest<PageResult<AdminProductFileInventoryItem>>(
      `/admin/files${qs(params)}`,
    );
  },
  async downloadProductFile(
    productId: string,
    fileId: string,
    fileName: string,
  ) {
    const response = await authenticatedFetch(
      `${PUBLIC_API_BASE_URL}/admin/products/${productId}/files/${fileId}/download`,
    );
    if (!response.ok) {
      throw await apiErrorFromResponse(
        response,
        "Không thể tải tệp sản phẩm xuống. Vui lòng thử lại.",
      );
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  async approveProduct(id: string) {
    const result = await apiRequest<AdminProduct>(
      `/admin/products/${id}/approve`,
      {
        method: "PATCH",
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async rejectProduct(id: string, reason?: string) {
    const result = await apiRequest<AdminProduct>(
      `/admin/products/${id}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason }),
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async hideProduct(id: string) {
    const result = await apiRequest<AdminProduct>(
      `/admin/products/${id}/hide`,
      {
        method: "PATCH",
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async showProduct(id: string) {
    const result = await apiRequest<AdminProduct>(
      `/admin/products/${id}/show`,
      {
        method: "PATCH",
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async deleteProduct(id: string) {
    const result = await apiRequest<{ message: string }>(
      `/admin/products/${id}`,
      {
        method: "DELETE",
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  categories(params: { q?: string; page?: number } = {}) {
    return apiRequest<PageResult<AdminCategory>>(
      `/admin/categories${qs(params)}`,
    );
  },
  createCategory(payload: {
    name: string;
    description?: string;
    isActive?: boolean;
  }) {
    return apiRequest<AdminCategory>("/admin/categories", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateCategory(
    id: string,
    payload: Partial<{ name: string; description: string; isActive: boolean }>,
  ) {
    return apiRequest<AdminCategory>(`/admin/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteCategory(id: string) {
    return apiRequest<{ message: string }>(`/admin/categories/${id}`, {
      method: "DELETE",
    });
  },
  orders(params: { q?: string; status?: string; page?: number } = {}) {
    return apiRequest<PageResult<AdminOrder>>(`/admin/orders${qs(params)}`, {});
  },
  manualApproveOrder(id: string, note?: string) {
    return apiRequest<AdminOrder>(`/admin/orders/${id}/manual-approve`, {
      method: "POST",
      body: JSON.stringify({ note }),
    });
  },
  cancelOrder(id: string) {
    return apiRequest<OrderPaymentStatus>(`/admin/orders/${id}/cancel`, {
      method: "POST",
    });
  },
  reviews(
    params: { q?: string; status?: "visible" | "hidden"; page?: number } = {},
  ) {
    return apiRequest<PageResult<AdminReview>>(
      `/admin/reviews${qs(params)}`,
      {},
    );
  },
  hideReview(id: string) {
    return apiRequest<AdminReview>(`/admin/reviews/${id}/hide`, {
      method: "PATCH",
    });
  },
  showReview(id: string) {
    return apiRequest<AdminReview>(`/admin/reviews/${id}/show`, {
      method: "PATCH",
    });
  },
  deleteReview(id: string) {
    return apiRequest<{ message: string }>(`/admin/reviews/${id}`, {
      method: "DELETE",
    });
  },
  reports() {
    return apiRequest<AdminReport>("/admin/reports");
  },
  chatReports(
    params: {
      page?: number;
      limit?: number;
      q?: string;
      status?: AdminChatReportStatus | "";
      sortOrder?: "asc" | "desc";
    } = {},
  ) {
    return apiRequest<AdminChatReportsResult>(
      `/admin/chat-reports${qs(params)}`,
    );
  },
  chatReport(
    id: string,
    params: { messageLimit?: number; beforeMessageId?: string | null } = {},
  ) {
    return apiRequest<AdminChatReport>(
      `/admin/chat-reports/${id}${qs({
        messageLimit: params.messageLimit,
        beforeMessageId: params.beforeMessageId ?? undefined,
      })}`,
    );
  },
  async updateChatReportStatus(
    id: string,
    payload: { status: AdminChatReportStatus; adminNote?: string },
  ) {
    const result = await apiRequest<AdminChatReport>(
      `/admin/chat-reports/${id}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  lockChatConversation(id: string, reason?: string) {
    return apiRequest<AdminChatConversation>(
      `/admin/chat/conversations/${id}/lock`,
      {
        method: "PATCH",
        body: JSON.stringify({ reason }),
      },
    );
  },
  unlockChatConversation(id: string) {
    return apiRequest<AdminChatConversation>(
      `/admin/chat/conversations/${id}/unlock`,
      { method: "PATCH" },
    );
  },
  auditLogs(
    params: {
      page?: number;
      limit?: number;
      q?: string;
      action?: string;
      entityType?: string;
      fromDate?: string;
      toDate?: string;
    } = {},
  ) {
    return apiRequest<PageResult<AuditLog>>(
      `/admin/audit-logs${qs(params)}`,
      {},
    );
  },
  auditLogDetail(id: string) {
    return apiRequest<AuditLog>(`/admin/audit-logs/${id}`);
  },
  announcements() {
    return apiRequest<{ items: Announcement[] }>("/admin/announcements");
  },
  announcementsPage(
    params: { q?: string; page?: number; limit?: number } = {},
  ) {
    return apiRequest<PageResult<Announcement>>(
      `/admin/announcements/page${qs(params)}`,
    );
  },
  announcement(id: string) {
    return apiRequest<Announcement>(`/admin/announcements/${id}`);
  },
  createAnnouncement(payload: {
    title: string;
    content: string;
    type: AnnouncementType;
    isActive?: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
  }) {
    return apiRequest<Announcement>("/admin/announcements", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateAnnouncement(
    id: string,
    payload: Partial<{
      title: string;
      content: string;
      type: AnnouncementType;
      isActive: boolean;
      startsAt: string | null;
      endsAt: string | null;
    }>,
  ) {
    return apiRequest<Announcement>(`/admin/announcements/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  toggleAnnouncement(id: string) {
    return apiRequest<Announcement>(`/admin/announcements/${id}/toggle`, {
      method: "PATCH",
    });
  },
  deleteAnnouncement(id: string) {
    return apiRequest<{ message: string }>(`/admin/announcements/${id}`, {
      method: "DELETE",
    });
  },
  payouts(params: { q?: string; page?: number; status?: string } = {}) {
    return apiRequest<PageResult<PayoutRequest>>(`/admin/payouts${qs(params)}`);
  },
  payout(id: string) {
    return apiRequest<PayoutRequest>(`/admin/payouts/${id}`);
  },
  async approvePayout(id: string) {
    const result = await apiRequest<PayoutRequest>(
      `/admin/payouts/${id}/approve`,
      {
        method: "PATCH",
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async rejectPayout(id: string, adminNote?: string) {
    const result = await apiRequest<PayoutRequest>(
      `/admin/payouts/${id}/reject`,
      {
        method: "PATCH",
        body: JSON.stringify({ adminNote }),
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async markPayoutPaid(
    id: string,
    payload: {
      payoutProvider?: string;
      payoutReference?: string;
      adminNote?: string;
    },
    proof: File,
  ) {
    const body = new FormData();
    body.set("proof", proof);
    body.set("payoutReference", payload.payoutReference ?? "");
    body.set("adminNote", payload.adminNote ?? "");
    const result = await apiRequest<PayoutRequest>(
      `/admin/payouts/${id}/mark-paid`,
      {
        method: "PATCH",
        body,
      },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async releaseWalletTransaction(id: string) {
    const result = await apiRequest<SellerTransaction>(
      `/admin/wallet-transactions/${id}/release`,
      { method: "PATCH" },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  pendingSellerTransactions(
    params: { q?: string; status?: string; page?: number; limit?: number } = {},
  ) {
    return apiRequest<PageResult<SellerTransaction>>(
      `/admin/seller-transactions/pending${qs(params)}`,
    );
  },
  async releaseSellerTransaction(id: string) {
    const result = await apiRequest<SellerTransaction>(
      `/admin/seller-transactions/${id}/release`,
      { method: "POST" },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  async holdSellerTransaction(id: string) {
    const result = await apiRequest<SellerTransaction>(
      `/admin/seller-transactions/${id}/hold`,
      { method: "POST" },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  refunds(
    params: {
      q?: string;
      page?: number;
      limit?: number;
      status?: RefundStatus | "";
    } = {},
  ) {
    return apiRequest<RefundPage>(`/admin/refunds${qs(params)}`);
  },
  refund(id: string) {
    return apiRequest<Refund>(`/admin/refunds/${id}`);
  },
  async approveRefund(id: string, adminNote?: string) {
    const result = await apiRequest<Refund>(`/admin/refunds/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ adminNote }),
    });
    notifyAdminActionCountsChanged();
    return result;
  },
  async rejectRefund(id: string, adminNote: string) {
    const result = await apiRequest<Refund>(`/admin/refunds/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ adminNote }),
    });
    notifyAdminActionCountsChanged();
    return result;
  },
  async completeRefund(
    id: string,
    payload: { manualRefundReference: string; adminNote?: string },
  ) {
    const result = await apiRequest<Refund>(`/admin/refunds/${id}/complete`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    notifyAdminActionCountsChanged();
    return result;
  },
};
