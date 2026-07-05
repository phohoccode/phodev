export const CHAT_UNREAD_CHANGED_EVENT = "codemarket:chat-unread-changed";

export type ChatUnreadChangedDetail = {
  unreadConversationsCount?: number;
  totalUnreadCount?: number;
};

export function emitChatUnreadChanged(detail?: ChatUnreadChangedDetail) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_UNREAD_CHANGED_EVENT, { detail }));
}
