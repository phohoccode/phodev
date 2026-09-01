import type { Product, ProductCoupon } from './product';
import type { RefundSummary } from './refund';

export type OrderStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
export type PaymentStatus = 'pending' | 'success' | 'failed' | 'cancelled';
export type PaymentMethod = 'mock' | 'payos' | 'vnpay' | 'momo' | 'paypal';

export interface CartItem {
  id: string;
  productId: string;
  price: number;
  originalPrice: number;
  discountAmount: number;
  lineTotal: number;
  coupon?: ProductCoupon | null;
  couponError?: string | null;
  product: Pick<Product, 'id' | 'title' | 'slug' | 'price' | 'category' | 'seller'> & {
    thumbnailUrl?: string | null;
  };
}

export interface Cart {
  id: string;
  userId: string;
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  discountTotal: number;
  total: number;
  updatedAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  userId: string;
  amount: number;
  method: PaymentMethod;
  provider?: string | null;
  status: PaymentStatus;
  transactionId?: string | null;
  providerTransactionId?: string | null;
  orderCode?: string | null;
  checkoutUrl?: string | null;
  qrCode?: string | null;
  expiredAt?: string | null;
  failedReason?: string | null;
  paidAt?: string | null;
  createdAt: string;
}

export interface PayosPaymentResponse {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  payment: Payment | null;
}

export interface OrderPaymentStatus {
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  paidAt?: string | null;
  total: number;
  payment: Payment | null;
}

export interface OrderItem {
  id: string;
  productId: string;
  sellerId: string;
  productTitle: string;
  productSlug: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  discountAmount: number;
  couponId?: string | null;
  couponCode?: string | null;
  couponType?: "fixed" | "percent" | null;
  couponValue?: number | null;
  product?: Product & {
    files?: DownloadFile[];
  };
  refund?: RefundSummary | null;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  subtotal: number;
  discountTotal: number;
  total: number;
  paidAt?: string | null;
  createdAt: string;
  items: OrderItem[];
  payments: Payment[];
}

export interface OrderPage {
  items: Order[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface DownloadFile {
  id: string;
  originalName: string;
  fileName: string;
  fileExt: string;
  mimeType: string;
  size: number;
  version?: string | null;
  createdAt: string;
}

export interface PurchasedProduct {
  orderItemId: string;
  order: {
    id: string;
    orderNumber: string;
    paidAt?: string | null;
  };
  product: Product;
  files: DownloadFile[];
}
