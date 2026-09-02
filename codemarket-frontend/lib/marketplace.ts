import { apiRequest } from './api';
import { notifyAdminActionCountsChanged } from './admin-action-counts';
import type {
  Dispute,
  DisputeResolutionOutcome,
  DisputePage,
  DisputeCommentPage,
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
  async adminUpdate(id: string, payload: { status: ProductReportStatus; adminNote?: string }) {
    const result = await apiRequest<ProductReport>(`/reports/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    notifyAdminActionCountsChanged();
    return result;
  },
  async hideProduct(id: string) {
    const result = await apiRequest<ProductReport>(`/reports/admin/${id}/hide-product`, {
      method: 'PATCH',
    });
    notifyAdminActionCountsChanged();
    return result;
  },
};

export const disputeApi = {
  create(payload: {
    orderId: string;
    orderItemId: string;
    reason: DisputeReason;
    description: string;
    attachments?: File[];
  }) {
    const formData = new FormData();
    formData.set('orderId', payload.orderId);
    formData.set('orderItemId', payload.orderItemId);
    formData.set('reason', payload.reason);
    formData.set('description', payload.description);
    payload.attachments?.forEach((file) => formData.append('attachments', file));

    return apiRequest<Dispute>('/disputes', {
      method: 'POST',
      body: formData,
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
  commentsPage(id: string, params: { page?: number; limit?: number } = {}) {
    return apiRequest<DisputeCommentPage>(`/disputes/${id}/comments/page${qs(params)}`);
  },
  comment(id: string, message: string, attachments: File[] = []) {
    const formData = new FormData();
    formData.set('message', message);
    attachments.forEach((file) => formData.append('attachments', file));

    return apiRequest(`/disputes/${id}/comments`, {
      method: 'POST',
      body: formData,
    });
  },
  async adminUpdate(id: string, payload: { status: DisputeStatus; outcome?: DisputeResolutionOutcome; adminNote?: string; resolution?: string }) {
    const result = await apiRequest<Dispute>(`/admin/disputes/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    notifyAdminActionCountsChanged();
    return result;
  },
};
