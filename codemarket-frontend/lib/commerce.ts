import type {
  Cart,
  DownloadFile,
  Order,
  OrderPaymentStatus,
  PayosPaymentResponse,
  Payment,
  PurchasedProduct,
} from '@/types/order';
import type { CursorPageResult, PageResult } from '@/types/admin';
import type {
  Refund,
  RefundDestinationInput,
  RefundPage,
} from '@/types/refund';
import { PUBLIC_API_BASE_URL } from './constants';
import {
  apiRequest,
  authenticatedFetch,
  apiErrorFromResponse,
} from './api';

export const cartApi = {
  getCart() {
    return apiRequest<Cart>('/cart');
  },
  addItem(productId: string) {
    return apiRequest<Cart>('/cart/items', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
  },
  removeItem(itemId: string) {
    return apiRequest<Cart>(`/cart/items/${itemId}`, {
      method: 'DELETE',
    });
  },
  applyCoupon(itemId: string, code: string) {
    return apiRequest<Cart>(`/cart/items/${itemId}/coupon`, {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  },
  removeCoupon(itemId: string) {
    return apiRequest<Cart>(`/cart/items/${itemId}/coupon`, {
      method: 'DELETE',
    });
  },
  clear() {
    return apiRequest<Cart>('/cart', {
      method: 'DELETE',
    });
  },
};
export const orderApi = {
  createFromCart(idempotencyKey: string) {
    return apiRequest<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify({ idempotencyKey }),
    });
  },
  getMine() {
    return apiRequest<Order[]>('/orders');
  },
  getMinePage(params: { page?: number; limit?: number } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const query = search.toString();
    return apiRequest<PageResult<Order>>(`/orders/page${query ? `?${query}` : ''}`);
  },
  getOne(orderId: string) {
    return apiRequest<Order>(`/orders/${orderId}`);
  },
  cancel(orderId: string) {
    return apiRequest<OrderPaymentStatus>(`/orders/${orderId}/cancel`, {
      method: 'POST',
    });
  },
};

export const refundApi = {
  request(payload: RefundDestinationInput & {
    orderId: string;
    orderItemId: string;
    reason: string;
    disputeId?: string;
  }) {
    return apiRequest<Refund>('/refunds', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMine(params: { page?: number; status?: string } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.status) search.set('status', params.status);
    const query = search.toString();
    return apiRequest<RefundPage>(`/refunds${query ? `?${query}` : ''}`);
  },
  getOne(id: string) {
    return apiRequest<Refund>(`/refunds/${id}`);
  },
  updateDestination(id: string, payload: RefundDestinationInput) {
    return apiRequest<Refund>(`/refunds/${id}/destination`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};

export const paymentApi = {
  payMock(orderId: string, shouldSucceed = true) {
    return apiRequest<Payment>('/payments/mock', {
      method: 'POST',
      body: JSON.stringify({ orderId, shouldSucceed }),
    });
  },
  createPayos(orderId: string) {
    return apiRequest<PayosPaymentResponse>('/payments/payos/create', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    });
  },
  getOrderStatus(orderId: string) {
    return apiRequest<OrderPaymentStatus>(`/payments/orders/${orderId}/status`);
  },
  getOrderPaymentsPage(orderId: string, params: { page?: number; limit?: number } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const query = search.toString();
    return apiRequest<PageResult<Payment>>(`/orders/${orderId}/payments/page${query ? `?${query}` : ''}`);
  },
};

export const downloadApi = {
  getPurchasedProducts() {
    return apiRequest<PurchasedProduct[]>('/downloads');
  },
  /** @deprecated Use getPurchasedProductSummariesPage for bounded product cards. */
  getPurchasedProductsPage(params: { page?: number; limit?: number } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const query = search.toString();
    return apiRequest<PageResult<PurchasedProduct>>(`/downloads/page${query ? `?${query}` : ''}`);
  },
  getPurchasedProductSummariesPage(params: { page?: number; limit?: number } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const query = search.toString();
    return apiRequest<PageResult<PurchasedProduct>>(`/downloads/summary/page${query ? `?${query}` : ''}`);
  },
  /** @deprecated Use getProductFilesPage for bounded history loading. */
  getProductFiles(productId: string) {
    return apiRequest<DownloadFile[]>(`/downloads/products/${productId}`);
  },
  getProductFilesPage(
    productId: string,
    params: { cursor?: string; limit?: number } = {},
  ) {
    const search = new URLSearchParams();
    if (params.cursor) search.set('cursor', params.cursor);
    if (params.limit) search.set('limit', String(params.limit));
    const query = search.toString();
    return apiRequest<CursorPageResult<DownloadFile>>(
      `/downloads/products/${productId}/page${query ? `?${query}` : ''}`,
    );
  },
  async downloadFile(fileId: string, fileName: string) {
    const response = await authenticatedFetch(`${PUBLIC_API_BASE_URL}/downloads/files/${fileId}`);

    if (!response.ok) {
      throw await apiErrorFromResponse(
        response,
        'Không thể tải sản phẩm xuống. Vui lòng thử lại.',
      );
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
