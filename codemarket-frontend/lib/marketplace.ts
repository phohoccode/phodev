import { apiRequest } from './api';
import type {
  Dispute,
  DisputePage,
  DisputeReason,
  DisputeStatus,
  MyProductReport,
  MyProductReportPage,
  ProductReport,
  ProductReportPage,
  ProductReportReason,
  ProductReportStatus,
} from '@/types/marketplace';

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : '';
}

export const productReportApi = {
  create(productId: string, payload: { reason: ProductReportReason; description?: string }) {
    return apiRequest<ProductReport>(`/products/${productId}/reports`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  mine(params: { status?: ProductReportStatus; page?: number; limit?: number } = {}) {
    return apiRequest<MyProductReportPage>(`/reports/my${qs(params)}`);
  },
  myDetail(id: string) {
    return apiRequest<MyProductReport>(`/reports/my/${id}`);
  },
  adminList(params: { q?: string; status?: ProductReportStatus; page?: number } = {}) {
    return apiRequest<ProductReportPage>(`/reports/admin${qs(params)}`);
  },
  adminDetail(id: string) {
    return apiRequest<ProductReport>(`/reports/admin/${id}`);
  },
  adminUpdate(id: string, payload: { status: ProductReportStatus; adminNote?: string }) {
    return apiRequest<ProductReport>(`/reports/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  hideProduct(id: string) {
    return apiRequest<ProductReport>(`/reports/admin/${id}/hide-product`, {
      method: 'PATCH',
    });
  },
};

export const disputeApi = {
  create(payload: { orderId: string; orderItemId: string; reason: DisputeReason; description: string }) {
    return apiRequest<Dispute>('/disputes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  mine(params: { q?: string; status?: DisputeStatus; page?: number } = {}) {
    return apiRequest<DisputePage>(`/me/disputes${qs(params)}`);
  },
  seller(params: { q?: string; status?: DisputeStatus; page?: number } = {}) {
    return apiRequest<DisputePage>(`/seller/disputes${qs(params)}`);
  },
  admin(params: { q?: string; status?: DisputeStatus; page?: number } = {}) {
    return apiRequest<DisputePage>(`/admin/disputes${qs(params)}`);
  },
  detail(id: string) {
    return apiRequest<Dispute>(`/disputes/${id}`);
  },
  comment(id: string, message: string) {
    return apiRequest(`/disputes/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    });
  },
  adminUpdate(id: string, payload: { status: DisputeStatus; adminNote?: string; resolution?: string }) {
    return apiRequest<Dispute>(`/admin/disputes/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
