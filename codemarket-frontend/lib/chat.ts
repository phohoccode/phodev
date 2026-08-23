import { API_BASE_URL } from "./constants";
import {
  apiRequest,
  getMaintenanceModeError,
  getUserFacingApiMessage,
} from "./api";
import type {
  ChatConversation,
  ChatConversationDetail,
  ChatConversationsResult,
  ChatMessage,
  ChatUnreadSummary,
  QuickReply,
} from "@/types/chat";

function qs(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const value = search.toString();
  return value ? `?${value}` : "";
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(
      getUserFacingApiMessage(
        response.status,
        data,
        "Không thể xử lý yêu cầu chat. Vui lòng thử lại.",
      ),
    );
  }

  return response.json() as Promise<T>;
}

class ChatHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ChatHttpError";
  }
}

function uploadFormData<T>(
  url: string,
  formData: FormData,
  onUploadProgress?: (progress: number) => void,
) {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onUploadProgress) return;
      onUploadProgress(
        Math.min(100, Math.round((event.loaded / event.total) * 100)),
      );
    };

    xhr.onload = () => {
      const data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      if (xhr.status >= 200 && xhr.status < 300) {
        onUploadProgress?.(100);
        resolve(data as T);
        return;
      }
      const maintenanceError = getMaintenanceModeError(
        xhr.status,
        data,
        "Không thể xử lý yêu cầu chat.",
      );
      if (maintenanceError) {
        reject(maintenanceError);
        return;
      }
      reject(
        new ChatHttpError(
          getUserFacingApiMessage(
            xhr.status,
            data,
            "Không thể xử lý yêu cầu chat. Vui lòng thử lại.",
          ),
          xhr.status,
        ),
      );
    };

    xhr.onerror = () =>
      reject(new ChatHttpError("Không thể kết nối máy chủ chat.", 0));
    xhr.send(formData);
  });
}

const conversationRequests = new Map<string, Promise<unknown>>();

function dedupeRequest<T>(key: string, request: () => Promise<T>) {
  const existing = conversationRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const next = request().finally(() => {
    globalThis.setTimeout(() => conversationRequests.delete(key), 250);
  });
  conversationRequests.set(key, next);
  return next;
}

export const chatApi = {
  createConversation(productId: string) {
    return apiRequest<ChatConversation>("/chat/conversations", {
      method: "POST",
      body: JSON.stringify({ productId }),
    });
  },
  listConversationsPage(
    params: {
      q?: string;
      page?: number;
      limit?: number;
      cursor?: string | null;
    } = {},
  ) {
    return dedupeRequest(
      `chat:conversations:${params.q ?? ""}:${params.page ?? 1}:${params.limit ?? 30}:${params.cursor ?? ""}`,
      () =>
        apiRequest<ChatConversationsResult>(
          `/chat/conversations${qs({
            q: params.q,
            page: params.page,
            limit: params.limit,
            cursor: params.cursor ?? undefined,
          })}`,
        ),
    );
  },
  getUnreadCount() {
    return apiRequest<ChatUnreadSummary>("/chat/unread-count");
  },
  getConversation(
    conversationId: string,
    page = 1,
    limit = 30,
    beforeMessageId?: string | null,
  ) {
    return dedupeRequest(
      `chat:conversation:${conversationId}:${page}:${limit}:${beforeMessageId ?? ""}`,
      () =>
        apiRequest<ChatConversationDetail>(
          `/chat/conversations/${conversationId}${qs({
            page,
            limit,
            beforeMessageId: beforeMessageId ?? undefined,
          })}`,
        ),
    );
  },
  getPinnedMessages(conversationId: string) {
    return apiRequest<ChatMessage[]>(
      `/chat/conversations/${conversationId}/pinned`,
    );
  },
  async sendMessage(payload: {
    conversationId: string;
    text?: string;
    image?: File | null;
    images?: File[];
    onUploadProgress?: (progress: number) => void;
  }) {
    const formData = new FormData();
    formData.set("conversationId", payload.conversationId);
    if (payload.text?.trim()) formData.set("text", payload.text.trim());
    if (payload.images?.length) {
      payload.images.forEach((image) => formData.append("images", image));
    } else if (payload.image) {
      formData.set("image", payload.image);
    }

    const request = () =>
      uploadFormData<ChatMessage>(
        `${API_BASE_URL}/chat/messages`,
        formData,
        payload.onUploadProgress,
      );

    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ChatHttpError) || error.status !== 401) {
        throw error;
      }
      const refreshed = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }).then((res) => (res.ok ? res.json() : null));

      if (refreshed) {
        return request();
      }

      throw error;
    }
  },
  markAsRead(conversationId: string) {
    return apiRequest<{
      message: string;
      markedCount: number;
      readAt?: string;
    }>("/chat/messages/read", {
      method: "PATCH",
      body: JSON.stringify({ conversationId }),
    });
  },
  revokeMessage(messageId: string) {
    return apiRequest<ChatMessage>(`/chat/messages/${messageId}/revoke`, {
      method: "PATCH",
    });
  },
  pinMessage(messageId: string) {
    return apiRequest<ChatMessage>(`/chat/messages/${messageId}/pin`, {
      method: "PATCH",
    });
  },
  unpinMessage(messageId: string) {
    return apiRequest<ChatMessage>(`/chat/messages/${messageId}/unpin`, {
      method: "PATCH",
    });
  },
  reportConversation(conversationId: string, reason: string) {
    return apiRequest<{ id: string; status: string }>("/chat/report", {
      method: "POST",
      body: JSON.stringify({ conversationId, reason }),
    });
  },
  listQuickReplies() {
    return apiRequest<QuickReply[]>("/chat/quick-replies");
  },
  createQuickReply(payload: {
    title: string;
    content: string;
    sortOrder?: number;
  }) {
    return apiRequest<QuickReply>("/chat/quick-replies", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },
  updateQuickReply(
    id: string,
    payload: Partial<Pick<QuickReply, "title" | "content" | "sortOrder">>,
  ) {
    return apiRequest<QuickReply>(`/chat/quick-replies/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },
  deleteQuickReply(id: string) {
    return apiRequest<{ message: string }>(`/chat/quick-replies/${id}`, {
      method: "DELETE",
    });
  },
  reorderQuickReplies(ids: string[]) {
    return apiRequest<QuickReply[]>("/chat/quick-replies/reorder", {
      method: "PATCH",
      body: JSON.stringify({ ids }),
    });
  },
};
