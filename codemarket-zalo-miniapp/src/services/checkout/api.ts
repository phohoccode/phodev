import { apiClient } from "@/services/api";
import type { Cart } from "@/services/cart";
import type { OrderPage, OrderPaymentStatus, OrderSummary, PayosPaymentResponse } from "./types";

export const checkoutApi = {
  getCart(signal?: AbortSignal): Promise<Cart> {
    return apiClient.get<Cart>("/cart", { signal });
  },
  applyCoupon(itemId: string, code: string): Promise<Cart> {
    return apiClient.post<Cart>(`/cart/items/${encodeURIComponent(itemId)}/coupon`, { code });
  },
  removeCoupon(itemId: string): Promise<Cart> {
    return apiClient.delete<Cart>(`/cart/items/${encodeURIComponent(itemId)}/coupon`);
  },
  createOrder(idempotencyKey: string): Promise<OrderSummary> {
    return apiClient.post<OrderSummary>("/orders", { idempotencyKey });
  },
  createPayos(orderId: string): Promise<PayosPaymentResponse> {
    return apiClient.post<PayosPaymentResponse>("/payments/payos/create", { orderId });
  },
  getOrderStatus(orderId: string): Promise<OrderPaymentStatus> {
    return apiClient.get<OrderPaymentStatus>(`/payments/orders/${encodeURIComponent(orderId)}/status`);
  },
  reconcilePayment(orderId: string): Promise<OrderPaymentStatus> {
    return apiClient.post<OrderPaymentStatus>(`/payments/orders/${encodeURIComponent(orderId)}/reconcile`);
  },
  cancelOrder(orderId: string): Promise<OrderPaymentStatus> {
    return apiClient.post<OrderPaymentStatus>(`/orders/${encodeURIComponent(orderId)}/cancel`);
  },
  getOrder(orderId: string): Promise<OrderSummary> {
    return apiClient.get<OrderSummary>(`/orders/${encodeURIComponent(orderId)}`);
  },
  getOrders(page = 1, limit = 20): Promise<OrderPage> {
    return apiClient.get<OrderPage>("/orders/page", { query: { page, limit } });
  },
};
