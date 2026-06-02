import type {
  AdminCategory,
  AdminOrder,
  AdminProduct,
  AdminReport,
  AdminReview,
  AdminUser,
  AuditLog,
  PageResult,
} from "@/types/admin";
import type { UserRole } from "@/types/user";
import type { PayoutRequest, SellerTransaction } from "@/types/seller";
import { apiRequest } from "./api";

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}

export const adminApi = {
  users(params: { q?: string; page?: number } = {}) {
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
  products(params: { q?: string; page?: number } = {}) {
    return apiRequest<PageResult<AdminProduct>>(`/admin/products${qs(params)}`);
  },
  approveProduct(id: string) {
    return apiRequest<AdminProduct>(`/admin/products/${id}/approve`, {
      method: "PATCH",
    });
  },
  rejectProduct(id: string, reason?: string) {
    return apiRequest<AdminProduct>(`/admin/products/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ reason }),
    });
  },
  hideProduct(id: string) {
    return apiRequest<AdminProduct>(`/admin/products/${id}/hide`, {
      method: "PATCH",
    });
  },
  showProduct(id: string) {
    return apiRequest<AdminProduct>(`/admin/products/${id}/show`, {
      method: "PATCH",
    });
  },
  deleteProduct(id: string) {
    return apiRequest<{ message: string }>(`/admin/products/${id}`, {
      method: "DELETE",
    });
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
  orders(params: { status?: string; page?: number } = {}) {
    return apiRequest<PageResult<AdminOrder>>(`/admin/orders${qs(params)}`, {});
  },
  reviews(params: { q?: string; page?: number } = {}) {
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
  auditLogs(params: { page?: number } = {}) {
    return apiRequest<PageResult<AuditLog>>(
      `/admin/audit-logs${qs(params)}`,
      {},
    );
  },
  payouts(params: { page?: number; status?: string } = {}) {
    return apiRequest<PageResult<PayoutRequest>>(`/admin/payouts${qs(params)}`);
  },
  payout(id: string) {
    return apiRequest<PayoutRequest>(`/admin/payouts/${id}`);
  },
  approvePayout(id: string) {
    return apiRequest<PayoutRequest>(`/admin/payouts/${id}/approve`, {
      method: "PATCH",
    });
  },
  rejectPayout(id: string, adminNote?: string) {
    return apiRequest<PayoutRequest>(`/admin/payouts/${id}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ adminNote }),
    });
  },
  markPayoutPaid(
    id: string,
    payload: {
      payoutProvider?: string;
      payoutReference?: string;
      adminNote?: string;
    },
  ) {
    return apiRequest<PayoutRequest>(`/admin/payouts/${id}/mark-paid`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  releaseWalletTransaction(id: string) {
    return apiRequest<SellerTransaction>(
      `/admin/wallet-transactions/${id}/release`,
      { method: "PATCH" },
    );
  },
  pendingSellerTransactions(params: { page?: number; limit?: number } = {}) {
    return apiRequest<PageResult<SellerTransaction>>(
      `/admin/seller-transactions/pending${qs(params)}`,
    );
  },
  releaseSellerTransaction(id: string) {
    return apiRequest<SellerTransaction>(
      `/admin/seller-transactions/${id}/release`,
      { method: "POST" },
    );
  },
  holdSellerTransaction(id: string) {
    return apiRequest<SellerTransaction>(
      `/admin/seller-transactions/${id}/hold`,
      { method: "POST" },
    );
  },
};
