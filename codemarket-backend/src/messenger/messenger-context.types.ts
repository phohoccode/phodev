import type { MessengerLinkStatus } from "@prisma/client";

export type TrustedMessengerContext = {
  conversationId: string;
  pageId: string;
  psid: string;
  linkStatus: MessengerLinkStatus;
  linkedUserId?: string;
};

export type MessengerHistoryItem = {
  role: "user" | "assistant";
  content: string;
};

export type MessengerConversationContext = {
  summary?: string;
  recentMessages: MessengerHistoryItem[];
};

export type RecordedInboundMessage = {
  duplicate: boolean;
  messageId?: string;
  context?: TrustedMessengerContext;
};
