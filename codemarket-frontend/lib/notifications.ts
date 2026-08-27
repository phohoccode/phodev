import type {
  UnreadCountResponse,
  UserNotification,
  UserNotificationList,
  NotificationPreference,
  NotificationPreferenceCategory,
} from "@/types/notification";
import { apiRequest } from "./api";

export const NOTIFICATIONS_CHANGED_EVENT = "codemarket:notifications-changed";

export const notificationsApi = {
  getPreferences() {
    return apiRequest<{ preferences: NotificationPreference[] }>(
      "/notifications/preferences",
    );
  },
  updatePreference(
    category: NotificationPreferenceCategory,
    emailEnabled: boolean,
  ) {
    return apiRequest<{ preferences: NotificationPreference[] }>(
      `/notifications/preferences/${category}`,
      { method: "PATCH", body: JSON.stringify({ emailEnabled }) },
    );
  },
  getUnreadCount() {
    return apiRequest<UnreadCountResponse>("/notifications/unread-count");
  },
  getNotifications(
    params: { page?: number; limit?: number; unread?: boolean } = {},
  ) {
    const search = new URLSearchParams();
    if (params.page) search.set("page", String(params.page));
    if (params.limit) search.set("limit", String(params.limit));
    if (params.unread) search.set("unread", "true");
    const query = search.toString();
    return apiRequest<UserNotificationList>(
      `/notifications${query ? `?${query}` : ""}`,
    );
  },
  markRead(id: string) {
    return apiRequest<UserNotification>(`/notifications/${id}/read`, {
      method: "PATCH",
    });
  },
  markAllRead() {
    return apiRequest<{ updatedCount: number }>("/notifications/read-all", {
      method: "POST",
    });
  },
};
