import type { Product, ProductCouponPayload } from './product';

export type SellerStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type ProductStatus =
  | 'draft'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'hidden'
  | 'admin_hidden';

export interface SellerProfile {
  id: string;
  userId: string;
  shopName: string;
  slug: string;
  bio?: string | null;
  avatarUrl?: string | null;
  status: SellerStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SellerProduct extends Product {
  status: ProductStatus;
  images: Array<{
    id: string;
    url: string;
    path?: string;
    key?: string;
    alt?: string | null;
    altText?: string | null;
    sortOrder: number;
    isThumbnail: boolean;
  }>;
  files: SellerProductSource[];
}

export interface SellerProductSource {
  id: string;
  originalName: string;
  fileExt: string;
  mimeType: string;
  size: number;
  version: string | null;
  changelog?: string | null;
  isActive: boolean;
  isCurrent: boolean;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SellerOrderVersionSnapshot {
  id: string;
  version: string | null;
  publishedAt?: string | null;
}

export interface SellerOrderRefund {
  id: string;
  status: string;
  source: string;
  walletStatus: string;
  amount: number;
  requestedAt: string;
  completedAt?: string | null;
  failureReason?: string | null;
}

export interface SellerOrderDispute {
  id: string;
  orderItemId: string;
  reason: string;
  status: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface SellerOrderTransaction {
  id: string;
  orderItemId?: string | null;
  type: SellerTransactionType;
  status: SellerTransactionStatus;
  grossAmount: number;
  platformFee: number;
  platformFeeRate: number;
  netAmount: number;
  availableAt?: string | null;
  releasedAt?: string | null;
  createdAt: string;
}

export interface SellerOrderFinance {
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: SellerTransactionStatus | 'multiple';
  transactions: SellerOrderTransaction[];
}

export interface SellerOrderTimelineEvent {
  key: string;
  at: string;
}

export interface SellerOrderItem {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  discountAmount?: number;
  couponCode?: string | null;
  purchasedVersion?: SellerOrderVersionSnapshot | null;
  currentVersion?: SellerOrderVersionSnapshot | null;
  refund?: SellerOrderRefund | null;
  dispute?: SellerOrderDispute | null;
}

export interface SellerOrder {
  id: string;
  orderNumber: string;
  status: 'pending' | 'paid' | 'cancelled' | 'refunded';
  total: number;
  createdAt: string;
  paidAt?: string | null;
  user?: { id: string; email: string; fullName?: string | null };
  items: SellerOrderItem[];
  sellerFinance?: SellerOrderFinance | null;
  transactions?: SellerOrderTransaction[];
  disputes?: SellerOrderDispute[];
  timeline?: SellerOrderTimelineEvent[];
}

export interface SellerRevenue {
  totalRevenue: number;
  totalSales: number;
  orderItemCount: number;
  followerCount: number;
  monthlyRevenue: Array<{ month: string; revenue: number }>;
  topProducts: Array<{
    productId: string;
    title: string;
    slug: string;
    sales: number;
    revenue: number;
    thumbnail?: string | null;
    status?: ProductStatus | null;
    isAvailable?: boolean;
  }>;
}

export interface SellerProductPayload {
  categoryId: string;
  title: string;
  shortDescription?: string;
  description: string;
  price: number;
  demoUrl?: string;
  technologies?: string[];
  initialCoupon?: ProductCouponPayload;
}

export type SellerTransactionType = 'sale' | 'payout' | 'refund' | 'adjustment';
export type SellerTransactionStatus = 'pending' | 'available' | 'held' | 'paid' | 'refunded' | 'cancelled';
export type PayoutRequestStatus = 'pending' | 'approved' | 'rejected' | 'paid' | 'cancelled';

export interface SellerWallet {
  id: string;
  sellerId: string;
  totalRevenue: number;
  availableBalance: number;
  pendingBalance: number;
  heldBalance: number;
  withdrawnBalance: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export type SellerWalletAdjustmentDirection = "CREDIT" | "DEBIT";
export type SellerWalletAdjustmentReason =
  | "MANUAL_RECONCILIATION"
  | "REFUND_RECONCILIATION"
  | "PAYOUT_RECONCILIATION"
  | "TRANSACTION_CORRECTION"
  | "OTHER";
export type SellerWalletAdjustmentReferenceType =
  | "REFUND"
  | "DISPUTE"
  | "PAYOUT"
  | "ORDER"
  | "SELLER_TRANSACTION"
  | "OTHER";

export interface SellerWalletAdjustment {
  id: string;
  sellerId: string;
  walletId: string;
  direction: SellerWalletAdjustmentDirection;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  reason: SellerWalletAdjustmentReason;
  note?: string;
  referenceType?: SellerWalletAdjustmentReferenceType | null;
  referenceId?: string | null;
  performedByAdminId: string;
  performedByAdmin?: { id: string; email: string; fullName?: string | null };
  idempotencyKey: string;
  createdAt: string;
}

export interface SellerTransaction {
  id: string;
  sellerId: string;
  walletId: string;
  orderId?: string | null;
  orderItemId?: string | null;
  productId?: string | null;
  paymentId?: string | null;
  grossAmount: number;
  platformFee: number;
  platformFeeRate: number;
  netAmount: number;
  type: SellerTransactionType;
  status: SellerTransactionStatus;
  availableAt?: string | null;
  releasedAt?: string | null;
  releasedByAdminId?: string | null;
  createdAt: string;
  product?: { id: string; title: string; slug: string } | null;
  seller?: { id: string; shopName: string; slug: string } | null;
  order?: {
    id: string;
    orderNumber: string;
    total?: number;
    paidAt?: string | null;
    user?: { id: string; email: string; fullName?: string | null };
  } | null;
  orderItem?: {
    id: string;
    productTitle: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    discountAmount?: number;
    couponCode?: string | null;
  } | null;
}

export interface SellerPayoutMethod {
  id: string;
  sellerId: string;
  bankName: string;
  bankBin?: string | null;
  bankAccountNumber: string;
  bankAccountName: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutRequest {
  sellerVisibleMessage?: string | null;
  paymentProof?: { id: string; originalName: string; mimeType: string; size: number; createdAt: string } | null;
  issue?: { id: string; status: 'OPEN' | 'RESOLVED'; message: string; resolutionNote?: string | null; createdAt: string; resolvedAt?: string | null } | null;
  id: string;
  sellerId: string;
  walletId: string;
  amount: number;
  status: PayoutRequestStatus;
  bankName: string;
  bankBin?: string | null;
  bankAccountNumber: string;
  bankAccountName: string;
  adminNote?: string | null;
  requestedAt: string;
  approvedAt?: string | null;
  rejectedAt?: string | null;
  paidAt?: string | null;
  payoutProvider?: string | null;
  payoutReference?: string | null;
  seller?: { id: string; shopName: string; slug: string };
  wallet?: SellerWallet;
  processedBy?: { id: string; email: string; fullName?: string | null } | null;
}

export interface SellerPayoutLimits {
  dailyLimit: number;
  requestedToday: number;
  remainingToday: number;
  minPayoutAmount: number;
  availableBalance: number;
}
