import type { Cart } from "@/services/cart";

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  method: string;
  status: "pending" | "success" | "failed" | "cancelled";
  checkoutUrl?: string | null;
  qrCode?: string | null;
  orderCode?: string | null;
  expiredAt?: string | null;
  paidAt?: string | null;
}

export interface PayosPaymentResponse {
  orderId: string;
  orderNumber: string;
  status: "pending" | "paid" | "cancelled" | "refunded";
  payment: Payment | null;
}

export interface OrderPaymentStatus extends PayosPaymentResponse {
  total: number;
  paidAt?: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: "pending" | "paid" | "cancelled" | "refunded";
  subtotal: number;
  discountTotal: number;
  total: number;
  paidAt?: string | null;
  createdAt?: string;
  items: Array<{ id: string; productId: string; productTitle: string; productSlug: string; unitPrice: number; totalPrice: number; quantity: number }>;
  payments: Payment[];
}

export interface CheckoutPreview {
  cart: Cart;
}
