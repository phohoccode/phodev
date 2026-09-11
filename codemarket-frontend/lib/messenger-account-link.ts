import { apiRequest } from "./api";

export type MessengerConnection = {
  id: string;
  label: string;
  linkedAt: string | null;
  lastMessageAt: string;
};

export function confirmMessengerLink(token: string) {
  return apiRequest<{ linked: true }>("/messenger/account-link/confirm", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function listMessengerConnections() {
  return apiRequest<MessengerConnection[]>(
    "/messenger/account-link/connections",
  );
}

export function unlinkMessengerConnection(conversationId: string) {
  return apiRequest<{ unlinked: true }>(
    `/messenger/account-link/connections/${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
}
