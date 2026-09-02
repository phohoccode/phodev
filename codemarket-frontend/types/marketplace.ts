import type { PageResult } from "./admin";

export type ProductReportReason =
  | "copyright"
  | "broken_file"
  | "spam_or_scam"
  | "inappropriate"
  | "other";

export type ProductReportStatus =
  | "pending"
  | "reviewing"
  | "resolved"
  | "rejected";

export type DisputeReason =
  | "download_failed"
  | "wrong_description"
  | "severe_bug"
  | "different_preview"
  | "seller_no_support"
  | "other";

export type DisputeStatus = "open" | "in_review" | "resolved" | "rejected";
export type DisputeResolutionOutcome = "SELLER_WON" | "BUYER_WON";

export interface DisputeAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface ProductReport {
  id: string;
  reason: ProductReportReason;
  description?: string | null;
  status: ProductReportStatus;
  adminNote?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  reporter: {
    id: string;
    email: string;
    fullName?: string | null;
    username?: string | null;
  };
  product: { id: string; title: string; slug: string; status: string };
  seller: { id: string; shopName: string; slug: string };
  resolvedBy?: { id: string; email: string; fullName?: string | null } | null;
}

export interface MyProductReport {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productThumbnail?: string | null;
  sellerName?: string | null;
  reason: ProductReportReason;
  description?: string | null;
  status: ProductReportStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  product?: {
    id: string;
    title: string;
    slug: string;
    status: string;
    thumbnail?: string | null;
  } | null;
  seller?: { id: string; shopName: string; slug: string } | null;
}

export interface DisputeComment {
  id: string;
  authorRole: "buyer" | "seller" | "admin";
  senderRole?: "buyer" | "seller" | "admin";
  senderName?: string | null;
  message: string;
  attachments?: DisputeAttachment[];
  createdAt: string;
  author?: {
    id: string;
    email: string;
    fullName?: string | null;
    username?: string | null;
  };
}

export interface Dispute {
  id: string;
  reason: DisputeReason;
  description: string;
  status: DisputeStatus;
  adminNote?: string | null;
  resolution?: string | null;
  outcome?: DisputeResolutionOutcome | null;
  resolvedAt?: string | null;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paidAt?: string | null;
  };
  orderItem: {
    id: string;
    productTitle: string;
    productSlug: string;
    totalPrice: number;
  };
  product: { id: string; title: string; slug: string };
  buyer: {
    id: string;
    email: string;
    fullName?: string | null;
    username?: string | null;
  };
  seller: { id: string; shopName: string; slug: string };
  comments?: DisputeComment[];
  commentsTotal?: number;
}

export type DisputeCommentPage = PageResult<DisputeComment>;

export type ProductReportPage = PageResult<ProductReport>;
export type MyProductReportPage = PageResult<MyProductReport>;
export type DisputePage = PageResult<Dispute>;
