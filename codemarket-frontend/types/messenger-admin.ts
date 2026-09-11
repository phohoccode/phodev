export type MessengerConversationStatus =
  | "AI_ACTIVE"
  | "HUMAN_REQUIRED"
  | "HUMAN_ACTIVE"
  | "PAUSED"
  | "CLOSED";

export type MessengerHandoffReason =
  | "CUSTOMER_REQUEST"
  | "PAYMENT_ISSUE"
  | "REFUND_ISSUE"
  | "DISPUTE"
  | "ACCOUNT_ISSUE"
  | "PRODUCT_ISSUE"
  | "AI_UNCERTAIN"
  | "ABUSE_OR_ESCALATION"
  | "OTHER";

export type MessengerAdminUser = {
  id: string;
  email: string;
  fullName?: string | null;
  username?: string | null;
};

export type MessengerConversation = {
  id: string;
  pageId: string;
  userId?: string | null;
  status: MessengerConversationStatus;
  linkStatus: "UNLINKED" | "PENDING" | "LINKED" | "REVOKED";
  customerIdentifier: string;
  handoffReason?: MessengerHandoffReason | null;
  handoffSummary?: string | null;
  handoffVersion: number;
  handoffRequestedAt?: string | null;
  claimedAt?: string | null;
  firstHumanResponseAt?: string | null;
  humanEndedAt?: string | null;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  user?: MessengerAdminUser | null;
  assignedAdmin?: MessengerAdminUser | null;
  unreadCount?: number;
  lastMessage?: {
    text?: string | null;
    senderType: MessengerMessageSender;
    createdAt: string;
  } | null;
};

export type MessengerMessageSender = "CUSTOMER" | "AI" | "ADMIN" | "SYSTEM";
export type MessengerAdminMessage = {
  id: string;
  senderType: MessengerMessageSender;
  direction: "INBOUND" | "OUTBOUND";
  text?: string | null;
  deliveryStatus: "RECEIVED" | "PENDING" | "SENT" | "FAILED";
  clientMessageId?: string | null;
  occurredAt?: string | null;
  createdAt: string;
};

export type MessengerConversationDetail = MessengerConversation & {
  messages: MessengerAdminMessage[];
  nextCursor?: string | null;
};

export type MessengerPageSetting = {
  pageId: string;
  aiEnabled: boolean;
  paused: boolean;
  pauseReason?: string | null;
  updatedAt?: string | null;
  updatedBy?: MessengerAdminUser | null;
};

export type MessengerConversationPage = {
  items: MessengerConversation[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};
