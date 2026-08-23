import type {
  Cart,
  DownloadFile,
  Order,
  OrderPaymentStatus,
  PayosPaymentResponse,
  Payment,
  PurchasedProduct,
} from '@/types/order';
import type {
  Refund,
  RefundDestinationInput,
  RefundPage,
} from '@/types/refund';
import { API_BASE_URL } from './constants';
import {
  apiRequest,
  getMaintenanceModeError,
  getUserFacingApiMessage,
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
};

export const downloadApi = {
  getPurchasedProducts() {
    return apiRequest<PurchasedProduct[]>('/downloads');
  },
  getProductFiles(productId: string) {
    return apiRequest<DownloadFile[]>(`/downloads/products/${productId}`);
  },
  async downloadFile(fileId: string, fileName: string) {
    const response = await fetch(`${API_BASE_URL}/downloads/files/${fileId}`, {
      credentials: 'include',
    });

    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const maintenanceError = getMaintenanceModeError(
        response.status,
        data,
        'Không thể tải sản phẩm xuống. Vui lòng thử lại.',
      );
      if (maintenanceError) throw maintenanceError;
      throw new Error(
        getUserFacingApiMessage(
          response.status,
          data,
          'Không thể tải sản phẩm xuống. Vui lòng thử lại.',
        ),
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
