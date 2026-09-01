import type { Cart } from "@/services/cart";

export type PaymentAction = "RESUME" | "RETRY" | "NONE";

export interface Payment {
  id: string;
  orderId: string;
  amount: number;
  method: string;
  status: "pending" | "success" | "failed" | "cancelled";
  checkoutUrl?: string | null;
  qrCode?: string | null;
  orderCode?: string | null;
  paymentLinkId?: string | null;
  currency?: string | null;
  transferDescription?: string | null;
  providerStatus?: string | null;
  bank?: {
    bin?: string;
    accountNumber?: string;
    accountName?: string;
  };
  expiredAt?: string | null;
  isExpired?: boolean;
  paidAt?: string | null;
}

export interface PayosPaymentResponse {
  orderId: string;
  orderNumber: string;
  status: "pending" | "paid" | "cancelled" | "refunded";
  paymentAction?: PaymentAction;
  payment: Payment | null;
}

export interface OrderPaymentStatus extends PayosPaymentResponse {
  total: number;
  paidAt?: string | null;
  paymentAction: PaymentAction;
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
  paymentAction: PaymentAction;
  paymentExpiresAt?: string | null;
  items: Array<{
    id: string;
    productId: string;
    productTitle: string;
    productSlug: string;
    unitPrice: number;
    totalPrice: number;
    quantity: number;
    discountAmount?: number;
    couponCode?: string | null;
    seller?: { id: string; shopName: string; slug: string } | null;
    refund?: { id: string; status: string; reason?: string; amount?: number; requestedAt?: string; completedAt?: string | null } | null;
    product?: { id: string; title: string; slug: string; price?: number; files?: Array<{ id: string; originalName: string; fileExt?: string; size?: number }> } | null;
  }>;
  payments: Payment[];
}

export interface OrderPage {
  items: OrderSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface CheckoutPreview {
  cart: Cart;
}
