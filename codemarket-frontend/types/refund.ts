export type RefundStatus =
  | "REQUESTED"
  | "APPROVED"
  | "COMPLETED"
  | "REJECTED"
  | "FAILED";

export type RefundSource =
  | "BUYER_REQUEST"
  | "DISPUTE"
  | "LATE_PAYMENT"
  | "ADMIN";

export type RefundWalletStatus =
  | "HELD"
  | "MANUAL_REQUIRED"
  | "REVERSED"
  | "RELEASED";

export type RefundMethod =
  | "ORIGINAL_PAYMENT"
  | "MANUAL_BANK_TRANSFER";

export interface RefundDestinationInput {
  bankCode: string;
  accountNumber: string;
  accountName: string;
}
export interface RefundSummary {
  id: string;
  status: RefundStatus;
  source: RefundSource;
  walletStatus: RefundWalletStatus;
  reason: string;
  amount: number;
  requestedAt: string;
  completedAt?: string | null;
  failureReason?: string | null;
}

export interface Refund extends RefundSummary {
  idempotencyKey: string;
  orderId: string;
  orderItemId: string;
  paymentId: string;
  buyerId: string;
  sellerId: string;
  disputeId?: string | null;
  sourceTransactionId?: string | null;
  ledgerTransactionId?: string | null;
  sellerAmount: number;
  platformFee: number;
  provider: string;
  providerRefundId?: string | null;
  providerStatus?: string | null;
  refundMethod?: RefundMethod | null;
  refundBankCode?: string | null;
  refundBankName?: string | null;
  refundAccountNumber?: string | null;
  refundAccountName?: string | null;
  manualRefundReference?: string | null;
  adminNote?: string | null;
  reviewedAt?: string | null;
  rejectedAt?: string | null;
  updatedAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    total: number;
    paidAt?: string | null;
  };
  orderItem: {
    id: string;
    productId: string;
    productTitle: string;
    productSlug: string;
    unitPrice: number;
    totalPrice: number;
    discountAmount: number;
    couponCode?: string | null;
  };
  payment: {
    id: string;
    method: string;
    provider?: string | null;
    status: string;
    amount: number;
    transactionId?: string | null;
    providerTransactionId?: string | null;
    paidAt?: string | null;
  };
  buyer: { id: string; email: string; fullName?: string | null };
  seller: { id: string; shopName: string; slug: string };
  dispute?: { id: string; status: string; reason: string } | null;
  sourceTransaction?: {
    id: string;
    status: string;
    grossAmount: number;
    platformFee: number;
    netAmount: number;
    availableAt?: string | null;
    releasedAt?: string | null;
  } | null;
  processedBy?: {
    id: string;
    email: string;
    fullName?: string | null;
  } | null;
}

export interface RefundPage {
  items: Refund[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
