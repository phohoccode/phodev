import type { Category, Product } from "./product";
import type { Order } from "./order";
import type { ChatMessage } from "./chat";
import type { UserRole } from "./user";
import type { SellerStatus } from "./seller";

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface CursorPageResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface AdminUser {
  id: string;
  email: string;
  username?: string | null;
  fullName?: string | null;
  status: "active" | "blocked";
  createdAt: string;
  role: { id: string; name: UserRole };
  sellerProfile?: { id: string; shopName: string; status: string } | null;
}

export interface AdminSeller {
  id: string;
  userId: string;
  shopName: string;
  slug: string;
  bio?: string | null;
  avatarUrl?: string | null;
  status: SellerStatus;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string;
    username?: string | null;
    fullName?: string | null;
    status: "active" | "blocked";
    role: { name: UserRole };
  };
  _count: {
    products: number;
    orderItems: number;
    disputes: number;
    payoutRequests: number;
  };
}

export interface AdminProduct extends Product {
  status:
    | "draft"
    | "pending"
    | "approved"
    | "rejected"
    | "hidden"
    | "admin_hidden";
  rejectReason?: string | null;
  versions?: Array<{
    id: string;
    version: string | null;
    changelog?: string | null;
    originalName: string;
    fileExt: string;
    size: number;
    publishedAt?: string | null;
  }>;
}

export interface AdminProductFile {
  id: string;
  productId: string;
  originalName: string;
  fileExt: string;
  mimeType: string;
  size: number;
  version: string | null;
  changelog?: string | null;
  isActive: boolean;
  isCurrent: boolean;
  state: "current" | "historical";
  publishedAt?: string | null;
  createdAt: string;
}

export interface AdminProductFilesResult {
  product: {
    id: string;
    title: string;
    slug: string;
    status: AdminProduct["status"];
    deletedAt?: string | null;
    createdAt: string;
    updatedAt: string;
    category: { id: string; name: string; slug: string };
    seller: { id: string; shopName: string; slug: string };
  };
  currentSource: AdminProductFile | null;
  versions: AdminProductFile[];
}

export type AdminProductFileSummaryResult = Omit<
  AdminProductFilesResult,
  "versions"
>;

export interface AdminProductFileInventoryItem extends AdminProductFile {
  product: {
    id: string;
    title: string;
    slug: string;
    status: AdminProduct["status"];
    deletedAt?: string | null;
    seller: { id: string; shopName: string; slug: string };
  };
}

export interface AdminReview {
  id: string;
  rating: number;
  content?: string | null;
  status: "visible" | "hidden";
  createdAt: string;
  user: { id: string; email: string; fullName?: string | null };
  product: { id: string; title: string; slug: string };
}

export interface AdminReport {
  users: number;
  sellers: number;
  products: number;
  orders: number;
  totalRevenue: number;
  topProducts: Array<{
    id: string;
    title: string;
    slug: string;
    salesCount: number;
    status: AdminProduct["status"];
    thumbnail?: string | null;
    seller: {
      id: string;
      shopName: string;
      slug: string;
    };
  }>;
  monthlyRevenue: Array<{ month: string; revenue: number }>;
}

export interface AdminActionCounts {
  sellersPending: number;
  refundsActionable: number;
  sellerTransactionsActionable: number;
  disputes: number;
  payouts: {
    pendingReview: number;
    approvedAwaitingPayment: number;
    totalActionable: number;
  };
  productReports: number;
  chatReports: number;
  pendingProducts: number;
  messengerConversationsActionable: number;
  total: number;
}

export interface AuditLog {
  id: string;
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: UserRole | string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    fullName?: string | null;
    role?: UserRole | string | null;
  } | null;
}

export type AnnouncementType = "INFO" | "WARNING" | "SUCCESS" | "ERROR";

export interface Announcement {
  id: string;
  title: string;
  content: string;
  type: AnnouncementType;
  isActive: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdById?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: {
    id: string;
    email: string;
    fullName?: string | null;
  } | null;
}

export type AdminCategory = Category & {
  parentId?: string | null;
  isActive: boolean;
  createdAt: string;
};

export type AdminOrder = Order & {
  user?: { id: string; email: string; fullName?: string | null };
};

export type AdminChatReportStatus =
  | "OPEN"
  | "PROCESSING"
  | "RESOLVED"
  | "REJECTED";

export interface AdminChatUser {
  id: string;
  email: string;
  fullName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}

export interface AdminChatConversation {
  id: string;
  buyerId: string;
  sellerId: string;
  productId: string;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  buyerUnreadCount: number;
  sellerUnreadCount: number;
  isLocked: boolean;
  lockedAt?: string | null;
  lockReason?: string | null;
  buyer: AdminChatUser;
  seller: {
    id: string;
    userId: string;
    shopName?: string | null;
    slug?: string | null;
    avatarUrl?: string | null;
    user: AdminChatUser;
  };
  product: {
    id: string;
    title: string;
    slug: string;
    price: number;
    thumbnailUrl?: string | null;
    category?: { id: string; name: string; slug: string } | null;
  };
  messages?: ChatMessage[];
  messagePage?: {
    limit: number;
    hasMore: boolean;
    nextCursor?: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AdminChatReport {
  id: string;
  conversationId: string;
  reporterId: string;
  reason: string;
  status: AdminChatReportStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt: string;
  reporter: AdminChatUser;
  conversation: AdminChatConversation;
}

export interface AdminChatReportStats {
  total: number;
  open: number;
  processing: number;
  resolved: number;
  rejected: number;
}

export type AdminChatReportsResult = PageResult<AdminChatReport> & {
  stats: AdminChatReportStats;
};

export type R2CleanupJobStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "SKIPPED_REFERENCED";

export type R2CleanupBucket = "PUBLIC_IMAGES" | "PRIVATE_FILES";

export interface R2CleanupJob {
  id: string;
  logicalBucket: R2CleanupBucket;
  storageKey: string;
  entityType: string;
  entityId?: string | null;
  reason: string;
  status: R2CleanupJobStatus;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lockedAt?: string | null;
  lastError?: string | null;
  completedAt?: string | null;
  manualRetryCount: number;
  lastManualRetryAt?: string | null;
  lastManualRetryBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface R2CleanupSummary {
  counts: Record<R2CleanupJobStatus, number>;
  total: number;
  failedLast24h: number;
  failedLast7d: number;
  retryScheduled: number;
  processingStale: number;
  oldestPendingAt?: string | null;
  oldestPendingAgeSeconds?: number | null;
  generatedAt: string;
}

export interface R2CleanupBulkRetryResult {
  requestedCount: number;
  acceptedCount: number;
  skippedCount: number;
  acceptedIds: string[];
  skipped: Array<{ id: string; reason: string }>;
}
