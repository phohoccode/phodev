export type MessengerTextMessage = {
  senderPsid: string;
  recipientPageId: string;
  mid: string;
  text: string;
  timestamp?: number;
};

export type MetaWebhookPayload = {
  object?: unknown;
  entry?: unknown;
};
