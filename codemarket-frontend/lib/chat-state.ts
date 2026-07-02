export const CHAT_UNREAD_CHANGED_EVENT = "codemarket:chat-unread-changed";

export function emitChatUnreadChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_UNREAD_CHANGED_EVENT));
}
