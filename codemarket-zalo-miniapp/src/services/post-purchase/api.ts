import { apiClient } from "@/services/api";
import type { ApiRequestOptions } from "@/types/api";
import type { OrderSummary } from "@/services/checkout";
import type { Dispute, DownloadFile, PurchasedProduct, RefundPage, RefundSummary, ReviewEligibility } from "./types";

export const purchasesApi = {
  list(): Promise<OrderSummary[]> { return apiClient.get<OrderSummary[]>("/orders"); },
  get(id: string): Promise<OrderSummary> { return apiClient.get<OrderSummary>(`/orders/${encodeURIComponent(id)}`); },
};

export const secureDownloadApi = {
  purchased(): Promise<PurchasedProduct[]> { return apiClient.get<PurchasedProduct[]>("/downloads"); },
  files(productId: string): Promise<DownloadFile[]> { return apiClient.get<DownloadFile[]>(`/downloads/products/${encodeURIComponent(productId)}`); },
  async file(fileId: string): Promise<Blob> { return apiClient.requestBlob(`/downloads/files/${encodeURIComponent(fileId)}`); },
};

export const reviewsApi = {
  eligibility(productId: string): Promise<ReviewEligibility> { return apiClient.get<ReviewEligibility>(`/products/${encodeURIComponent(productId)}/reviews/eligibility`); },
  create(productId: string, rating: number, content: string): Promise<unknown> { return apiClient.post(`/products/${encodeURIComponent(productId)}/reviews`, { rating, content: content.trim() || undefined }); },
};

export const refundsApi = {
  list(): Promise<RefundPage> { return apiClient.get<RefundPage>("/refunds", { query: { page: 1, limit: 50 } }); },
  get(id: string): Promise<RefundSummary> { return apiClient.get<RefundSummary>(`/refunds/${encodeURIComponent(id)}`); },
  request(payload: { orderId: string; orderItemId: string; reason: string; bankCode: string; accountNumber: string; accountName: string }): Promise<RefundSummary> { return apiClient.post<RefundSummary>("/refunds", payload); },
};

export const disputesApi = {
  list(): Promise<{ items: Dispute[]; total: number; hasNext: boolean }> { return apiClient.get<{ items: Dispute[]; total: number; hasNext: boolean }>("/disputes/mine", { query: { page: 1, limit: 50 } }); },
  get(id: string): Promise<Dispute> { return apiClient.get<Dispute>(`/disputes/${encodeURIComponent(id)}`); },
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
