import { apiClient } from "@/services/api";
import type { ApiRequestOptions } from "@/types/api";
import type { OrderPage, OrderSummary } from "@/services/checkout";
import type { CursorPageResult, Dispute, DisputeCommentPage, DownloadFile, PurchasedProduct, RefundPage, RefundSummary, ReviewEligibility } from "./types";

export const purchasesApi = {
  list(page = 1, limit = 20): Promise<OrderPage> {
    return apiClient.get<OrderPage>("/orders/page", { query: { page, limit } });
  },
  get(id: string): Promise<OrderSummary> { return apiClient.get<OrderSummary>(`/orders/${encodeURIComponent(id)}`); },
};

export const secureDownloadApi = {
  purchased(): Promise<PurchasedProduct[]> { return apiClient.get<PurchasedProduct[]>("/downloads"); },
  /** @deprecated Use filesPage for bounded version history loading. */
  files(productId: string): Promise<DownloadFile[]> { return apiClient.get<DownloadFile[]>(`/downloads/products/${encodeURIComponent(productId)}`); },
  filesPage(productId: string, cursor?: string, limit = 10): Promise<CursorPageResult<DownloadFile>> {
    return apiClient.get<CursorPageResult<DownloadFile>>(
      `/downloads/products/${encodeURIComponent(productId)}/page`,
      { query: { cursor, limit } },
    );
  },
  async file(fileId: string): Promise<Blob> { return apiClient.requestBlob(`/downloads/files/${encodeURIComponent(fileId)}`); },
};

export const reviewsApi = {
  eligibility(productId: string): Promise<ReviewEligibility> { return apiClient.get<ReviewEligibility>(`/products/${encodeURIComponent(productId)}/reviews/eligibility`); },
  create(productId: string, rating: number, content: string): Promise<unknown> { return apiClient.post(`/products/${encodeURIComponent(productId)}/reviews`, { rating, content: content.trim() || undefined }); },
};

export const refundsApi = {
  list(page = 1, limit = 20): Promise<RefundPage> { return apiClient.get<RefundPage>("/refunds", { query: { page, limit } }); },
  get(id: string): Promise<RefundSummary> { return apiClient.get<RefundSummary>(`/refunds/${encodeURIComponent(id)}`); },
  request(payload: { orderId: string; orderItemId: string; reason: string; bankCode: string; accountNumber: string; accountName: string }): Promise<RefundSummary> { return apiClient.post<RefundSummary>("/refunds", payload); },
};

export const disputesApi = {
  list(page = 1, limit = 20): Promise<{ items: Dispute[]; total: number; page: number; limit: number; totalPages: number; hasNext: boolean; hasPrev: boolean }> { return apiClient.get("/disputes/mine", { query: { page, limit } }); },
  get(id: string): Promise<Dispute> { return apiClient.get<Dispute>(`/disputes/${encodeURIComponent(id)}`); },
  commentsPage(id: string, page = 1, limit = 20): Promise<DisputeCommentPage> {
    return apiClient.get<DisputeCommentPage>(`/disputes/${encodeURIComponent(id)}/comments/page`, { query: { page, limit } });
  },
  async create(payload: { orderId: string; orderItemId: string; reason: string; description: string; attachments: File[] }): Promise<Dispute> {
    const form = new FormData();
    form.append("orderId", payload.orderId); form.append("orderItemId", payload.orderItemId); form.append("reason", payload.reason); form.append("description", payload.description.trim());
    payload.attachments.forEach((file) => form.append("attachments", file, file.name));
    return apiClient.postForm<Dispute>("/disputes", form);
  },
  async attachment(
    disputeId: string,
    attachmentId: string,
    options?: Pick<ApiRequestOptions, "signal" | "timeoutMs">,
  ): Promise<Blob> {
    return apiClient.requestBlob(
      `/disputes/${encodeURIComponent(disputeId)}/attachments/${encodeURIComponent(attachmentId)}`,
      options,
    );
  },
};

export * from "./types";
