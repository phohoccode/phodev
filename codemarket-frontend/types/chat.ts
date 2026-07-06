import type { Product } from "./product";

export type MessageType = "TEXT" | "IMAGE" | "SYSTEM";
export type ConversationSide = "buyer" | "seller";

export interface ChatParticipant {
  type?: "buyer" | "seller";
  id: string;
  userId?: string;
  name?: string | null;
  email?: string | null;
  fullName?: string | null;
  username?: string | null;
  slug?: string | null;
  avatarUrl?: string | null;
  lastSeenAt?: string | null;
}

export interface ChatConversation {
  id: string;
  buyerId: string;
  sellerId: string;
  productId: string;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  unreadCount: number;
  buyerUnreadCount: number;
  sellerUnreadCount: number;
  isLocked?: boolean;
  lockedAt?: string | null;
  lockReason?: string | null;
  currentUserSide: ConversationSide;
  product: Pick<Product, "id" | "title" | "slug" | "price"> & {
    status?: string;
    thumbnailUrl?: string | null;
  };
  buyer: ChatParticipant;
  seller: ChatParticipant & {
    shopName?: string | null;
  };
  otherParticipant: ChatParticipant;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  receiverId: string;
  buyerId: string;
  sellerId: string;
  sellerUserId?: string;
  type: MessageType;
  text?: string | null;
  content?: string | null;
  image?: string | null;
  imageUrl?: string | null;
  images?: Array<{
    url: string;
    mimeType?: string | null;
    size?: number | null;
  }>;
  isRead: boolean;
  readAt?: string | null;
  isPinned?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  isRevoked?: boolean;
  revokedAt?: string | null;
  revokedBy?: string | null;
  isLatestMessage?: boolean;
  sender?: ChatParticipant;
  createdAt: string;
}

export interface QuickReply {
  id: string;
  sellerId: string;
  title: string;
  content: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatConversationDetail {
  conversation: ChatConversation;
  messages: ChatMessage[];
  page: number;
  limit: number;
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrev?: boolean;
  hasMore?: boolean;
  nextCursor?: string | null;
  oldestMessageId?: string | null;
}

export interface ChatConversationsResult {
  items: ChatConversation[];
  page: number;
  limit: number;
  total?: number;
  totalPages?: number;
  hasNext: boolean;
  hasPrev?: boolean;
  hasMore?: boolean;
  nextCursor?: string | null;
}

export interface ChatUnreadSummary {
  unreadConversationsCount: number;
  totalUnreadCount: number;
}
