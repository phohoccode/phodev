export interface DownloadFile {
  id: string;
  originalName: string;
  fileName?: string;
  fileExt?: string;
  mimeType?: string;
  size?: number;
  version?: string | null;
  createdAt?: string;
}

export interface CursorPageResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PurchasedProduct {
  orderItemId: string;
  order: { id: string; orderNumber: string; paidAt?: string | null };
  product: { id: string; title: string; slug: string; price?: number; files?: DownloadFile[] };
  files: DownloadFile[];
}

export interface ReviewEligibility { canReview: boolean; hasPurchased: boolean; hasReviewed: boolean; }
export interface Review {
  id: string;
  rating: number;
  content?: string | null;
  createdAt?: string;
}

export interface RefundSummary {
  id: string;
  status: string;
  reason: string;
  amount: number;
  requestedAt: string;
  completedAt?: string | null;
  failureReason?: string | null;
  orderId?: string;
  orderItemId?: string;
}

export interface RefundPage { items: RefundSummary[]; total: number; page: number; totalPages: number; hasNext: boolean; }

export interface DisputeAttachment { id: string; originalName: string; mimeType: string; size: number; }
export interface DisputeComment { id: string; message: string; senderRole?: string; senderName?: string | null; createdAt?: string; attachments?: DisputeAttachment[]; }
export interface Dispute {
  id: string;
  orderId: string;
  orderItemId: string;
  reason: string;
  description: string;
  status: string;
  outcome?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  order?: { id: string; orderNumber: string; status: string; paidAt?: string | null };
  orderItem?: { id: string; productTitle: string; productSlug: string; totalPrice: number };
  product?: { id: string; title: string; slug: string };
  seller?: { id: string; shopName: string; slug: string } | null;
  comments?: DisputeComment[];
  commentsTotal?: number;
}

export interface DisputeCommentPage {
  items: DisputeComment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
