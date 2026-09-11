import { apiRequest } from "./api";
import { notifyAdminActionCountsChanged } from "./admin-action-counts";
import type {
  MessengerConversation,
  MessengerConversationDetail,
  MessengerConversationPage,
  MessengerConversationStatus,
  MessengerPageSetting,
} from "@/types/messenger-admin";

function queryString(
  values: Record<string, string | number | boolean | undefined>,
) {
  const query = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

async function action(path: string) {
  const result = await apiRequest<MessengerConversation>(path, {
    method: "POST",
  });
  notifyAdminActionCountsChanged();
  return result;
}

export const messengerAdminApi = {
  conversations(params: {
    status?: MessengerConversationStatus | "";
    q?: string;
    pageId?: string;
    assignedToMe?: boolean;
    unassigned?: boolean;
    page?: number;
    limit?: number;
  }) {
    return apiRequest<MessengerConversationPage>(
      `/admin/messenger/conversations${queryString(params)}`,
    );
  },
  conversation(id: string, before?: string) {
    return apiRequest<MessengerConversationDetail>(
      `/admin/messenger/conversations/${encodeURIComponent(id)}${queryString({ before })}`,
    );
  },
  claim: (id: string) =>
    action(`/admin/messenger/conversations/${encodeURIComponent(id)}/claim`),
  takeOver: (id: string) =>
    action(
      `/admin/messenger/conversations/${encodeURIComponent(id)}/take-over`,
    ),
  returnToAi: (id: string) =>
    action(
      `/admin/messenger/conversations/${encodeURIComponent(id)}/return-to-ai`,
    ),
  pause: (id: string) =>
    action(`/admin/messenger/conversations/${encodeURIComponent(id)}/pause`),
  resume: (id: string) =>
    action(`/admin/messenger/conversations/${encodeURIComponent(id)}/resume`),
  close: (id: string) =>
    action(`/admin/messenger/conversations/${encodeURIComponent(id)}/close`),
  async reply(id: string, text: string, clientMessageId: string) {
    const result = await apiRequest(
      `/admin/messenger/conversations/${encodeURIComponent(id)}/messages`,
      { method: "POST", body: JSON.stringify({ text, clientMessageId }) },
    );
    notifyAdminActionCountsChanged();
    return result;
  },
  pages() {
    return apiRequest<MessengerPageSetting[]>("/admin/messenger/pages");
  },
  pageSetting(pageId: string, paused: boolean, reason?: string) {
    return apiRequest<MessengerPageSetting>(
      `/admin/messenger/pages/${encodeURIComponent(pageId)}`,
      { method: "PATCH", body: JSON.stringify({ paused, reason }) },
    );
  },
};
